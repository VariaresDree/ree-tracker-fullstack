// src/features/materials/useFileManager.js
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { app } from '../../config/firebaseDb';
import toast from 'react-hot-toast';
import {
  apiRequest,
  createFolder as apiCreateFolder,
  deleteMaterial, deleteFolder,
  updateFolder, updateMaterial,
  commitMaterialLink,
} from '../../services/dbQueries';
import { useStore } from '../../store/useStore';

// The Firebase files under an item: its own, or all of a folder's subtree. The
// server deletes the rows, but it can't reach these.
function firebaseFilesOf(id, isFolder, folders, materials) {
  const inFirebase = (m) => m.storagePath?.startsWith('board_materials/');
  if (!isFolder) return materials.filter((m) => m.id === id && inFirebase(m)).map((m) => m.storagePath);
  const ids = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const f of folders) if (ids.has(f.parentId) && !ids.has(f.id)) { ids.add(f.id); grew = true; }
  }
  return materials.filter((m) => ids.has(m.folderId) && inFirebase(m)).map((m) => m.storagePath);
}

// The vault UI uses a virtual 'root' id; the backend stores root as a null
// parent/folder FK (the client display filter already maps null → 'root').
const toBackendFolderId = (fid) => (!fid || fid === 'root' ? null : fid);

// Map a File's MIME type to the material `type` the vault renders/badges by.
const deriveType = (file) => {
  const t = file?.type || '';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('video/')) return 'video';
  if (t === 'application/pdf') return 'pdf';
  return 'file';
};

const isOfflineErr = (e) => e?.message?.includes('[OFFLINE]');

// Uploading is an admin's job, and learners open the same list: its code loads on the first upload or delete.
const storageKit = () => import('firebase/storage');

export const useFileManager = (currentUser, isAdmin) => {
  const [folders, setFolders] = useState([]);
  const [materials, setMaterials] = useState([]);
  // Shared quiz files, which sit in the same folders (never their bytes).
  const [quizFiles, setQuizFiles] = useState([]);
  // The open folder lives in the URL, pushed: Back goes up a level, and a reload
  // or a shared link stays put. A folder that's gone is the top level.
  const [params, setParams] = useSearchParams();
  const urlFolderId = params.get('folder');
  const [isLoading, setIsLoading] = useState(true);
  // null | 'offline' | 'failed'. The tab shows these instead of "This folder
  // is empty" — a failed load used to toast and then claim there was nothing.
  const [loadError, setLoadError] = useState(null);

  const [isUploading, setIsUploading] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState(null);

  // Depends on the account, not the user object (Firebase hands out a new one
  // on token refresh, which refetched everything).
  const uid = currentUser?.uid;

  const applyContents = (data) => {
    if (data && data.success) {
      setFolders(data.folders || []);
      setMaterials(data.materials || []);
      if (Array.isArray(data.quizFiles)) setQuizFiles(data.quizFiles);
      // A server from before quiz folders: its own list, all at the top level.
      else Promise.resolve().then(() => apiRequest('/api/quiz-files')).then((r) => setQuizFiles(r?.items || []), () => setQuizFiles([]));
    }
    setLoadError(null);
    setIsLoading(false);
  };
  const applyLoadError = (error) => {
    if (isOfflineErr(error)) {
      setLoadError('offline');
    } else {
      console.error("Handouts load failure:", error);
      setLoadError('failed');
    }
    setIsLoading(false);
  };

  // Try again, and the refresh after a change.
  const fetchContents = useCallback(async () => {
    if (!uid) return;
    setIsLoading(true);
    try {
      applyContents(await apiRequest('/api/materials'));
    } catch (error) {
      applyLoadError(error);
    }
  }, [uid]);

  // The first load sets state only in the request's callbacks.
  useEffect(() => {
    if (!uid) return undefined;
    let live = true;
    apiRequest('/api/materials').then(
      (data) => { if (live) applyContents(data); },
      (error) => { if (live) applyLoadError(error); },
    );
    return () => { live = false; };
  }, [uid]);

  // --- NAVIGATION ROUTING ---
  const currentFolderId = urlFolderId && (isLoading || folders.some((f) => f.id === urlFolderId)) ? urlFolderId : 'root';

  const breadcrumbs = useMemo(() => {
    const path = [];
    const byId = new Map(folders.map((f) => [f.id, f]));
    const seen = new Set();
    for (let f = byId.get(currentFolderId); f && !seen.has(f.id); f = byId.get(f.parentId)) {
      seen.add(f.id);
      path.unshift({ id: f.id, name: f.name });
    }
    return [{ id: 'root', name: 'Handouts' }, ...path];
  }, [folders, currentFolderId]);

  const goToFolder = (folderId, options) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (folderId && folderId !== 'root') next.set('folder', folderId);
    else next.delete('folder');
    return next;
  }, options);

  const navigateToFolder = (folderId) => goToFolder(folderId);
  const navigateToBreadcrumb = (index) => goToFolder(breadcrumbs[index]?.id);
  // A handout opened from a link: closing it shows the folder it's in.
  const revealFolder = (folderId) => goToFolder(folderId, { replace: true });

  // --- CRUD OPERATIONS (wired to materialRoutes; admin-only server-side) ---
  //
  // Every mutation below now handles the offline case the SAME way: on a
  // weak connection, apiRequest throws '[OFFLINE]' (hard 12s abort, or the
  // circuit breaker already open) — that used to be silently swallowed here
  // (`if (!isOfflineErr(error)) toast.error(...)` skipped the toast entirely
  // for exactly this case), so a move/create/delete/rename could no-op with
  // ZERO feedback: the admin believes it worked and navigates away. Now it
  // always shows an explicit "saved locally, will sync" toast AND queues the
  // write in the same durable outbox every other deferred mutation in the app
  // uses (useStore.queuePendingWrite), replayed by flushPendingWrites on
  // reconnect. Where it's safe to do so without fabricating a server id
  // (rename/move/delete act on an item that already HAS a real id), local
  // state is also updated optimistically so the UI reflects what will
  // actually be true once the queued write lands, instead of the stale
  // pre-mutation state.
  const createFolder = async (name) => {
    const parentId = toBackendFolderId(currentFolderId);
    try {
      await apiCreateFolder(name, parentId);
      await fetchContents();
      toast.success(`Folder "${name}" created.`);
    } catch (error) {
      if (isOfflineErr(error)) {
        // No server id yet, so we don't fabricate a folder row (a fake id
        // would break rename/move/delete attempted against it before sync) —
        // just make sure the admin knows this queued rather than vanished.
        useStore.getState().queuePendingWrite('/api/materials/folders', 'POST', { name, parentId });
        toast('Offline — "' + name + '" will be created when you reconnect.');
      } else {
        toast.error('Failed to create folder.');
      }
    }
  };

  const addMaterialRecord = async ({ name, url, type }) => {
    const payload = { folderId: toBackendFolderId(currentFolderId), name, type: type || 'file', url };
    try {
      await commitMaterialLink(payload);
      await fetchContents();
      toast.success(`Added "${name}".`);
    } catch (error) {
      if (isOfflineErr(error)) {
        useStore.getState().queuePendingWrite('/api/materials/upload', 'POST', payload);
        toast('Offline — "' + name + '" will be added when you reconnect.');
      } else {
        toast.error('Failed to add material.');
      }
    }
  };

  const deleteItem = async (id, isFolder) => {
    try {
      const files = firebaseFilesOf(id, isFolder, folders, materials);
      if (isFolder) await deleteFolder(id); else await deleteMaterial(id);
      // The row is gone, so a file that won't delete can't fail the delete. A
      // delete queued offline (below) leaves its file behind.
      if (files.length > 0) {
        storageKit().then(({ deleteObject, getStorage, ref }) => Promise.all(files.map((path) => deleteObject(ref(getStorage(app), path)))))
          .catch((err) => console.warn('Handout file not deleted', err));
      }
      await fetchContents();
      toast.success('Deleted.');
    } catch (error) {
      if (isOfflineErr(error)) {
        const endpoint = isFolder ? `/api/materials/folders/${id}` : `/api/materials/${id}`;
        useStore.getState().queuePendingWrite(endpoint, 'DELETE', null);
        // The delete WILL happen once the queued write lands — reflect that now.
        if (isFolder) setFolders(prev => prev.filter(f => f.id !== id));
        else setMaterials(prev => prev.filter(m => m.id !== id));
        toast('Offline — deletion queued, will sync when you reconnect.');
      } else {
        toast.error('Delete failed.');
      }
    }
  };

  const renameItem = async (id, isFolder, newName) => {
    try {
      if (isFolder) await updateFolder(id, { name: newName });
      else await updateMaterial(id, { name: newName });
      await fetchContents();
    } catch (error) {
      if (isOfflineErr(error)) {
        const endpoint = isFolder ? `/api/materials/folders/${id}` : `/api/materials/${id}`;
        useStore.getState().queuePendingWrite(endpoint, 'PATCH', { name: newName });
        if (isFolder) setFolders(prev => prev.map(f => f.id === id ? { ...f, name: newName } : f));
        else setMaterials(prev => prev.map(m => m.id === id ? { ...m, name: newName } : m));
        toast('Offline — rename will sync when you reconnect.');
      } else {
        toast.error('Rename failed.');
      }
    }
  };

  // Moves each of [{ id, type }] ('folder' | 'material' | 'quiz') into one folder,
  // then refreshes once. A quiz file has its own route: /api/materials would 404.
  const routeFor = (id, type, folderId) => {
    if (type === 'folder') return [`/api/materials/folders/${id}`, { parentId: folderId }];
    if (type === 'quiz') return [`/api/admin/quiz-files/${encodeURIComponent(id)}`, { folderId }];
    return [`/api/materials/${id}`, { folderId }];
  };
  const moveItems = async (items, targetFolderId) => {
    const folderId = toBackendFolderId(targetFolderId);
    let moved = 0;
    let queued = 0;
    let failed = 0;
    for (const { id, type } of items) {
      const [endpoint, body] = routeFor(id, type, folderId);
      try {
        if (type === 'folder') await updateFolder(id, body);
        else if (type === 'quiz') await apiRequest(endpoint, 'PATCH', body);
        else await updateMaterial(id, body);
        moved += 1;
      } catch (error) {
        if (!isOfflineErr(error)) { failed += 1; continue; }
        useStore.getState().queuePendingWrite(endpoint, 'PATCH', body);
        // Shown where it will be once the queued write lands.
        if (type === 'folder') setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, parentId: folderId } : f)));
        else if (type === 'quiz') setQuizFiles((prev) => prev.map((q) => (q.id === id ? { ...q, folderId } : q)));
        else setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, folderId } : m)));
        queued += 1;
      }
    }
    if (moved > 0) await fetchContents();
    if (failed > 0) toast.error(failed === items.length ? 'Move failed.' : `Moved ${moved + queued}; ${failed} didn’t move.`);
    else if (queued > 0) toast('Offline — saved locally, move will sync when you reconnect.');
    else toast.success(moved === 1 ? 'Moved.' : `Moved ${moved} items.`);
  };
  const moveItem = (itemId, itemType, targetFolderId) => moveItems([{ id: itemId, type: itemType }], targetFolderId);

  // Hides [{ id, type }] ('folder' | 'material') from learners, or shows them
  // again (2026-11-17). Nothing is deleted; the admin still sees them, marked.
  const setHidden = async (items, hidden) => {
    const targets = items.filter((x) => x.type === 'folder' || x.type === 'material');
    let done = 0; let queued = 0; let failed = 0;
    for (const { id, type } of targets) {
      const isFolder = type === 'folder';
      try {
        if (isFolder) await updateFolder(id, { hidden }); else await updateMaterial(id, { hidden });
        done += 1;
      } catch (error) {
        if (!isOfflineErr(error)) { failed += 1; continue; }
        useStore.getState().queuePendingWrite(isFolder ? `/api/materials/folders/${id}` : `/api/materials/${id}`, 'PATCH', { hidden });
        queued += 1;
      }
      // Shown as it will be, whether saved now or once the queued write lands.
      if (isFolder) setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, hidden } : f)));
      else setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, hidden } : m)));
    }
    if (failed > 0) {
      await fetchContents();
      toast.error(failed === targets.length ? 'That didn’t save.' : `${done + queued} saved; ${failed} didn’t.`);
    } else if (queued > 0) toast('Offline — saved locally, will sync when you reconnect.');
    else if (done > 0) toast.success(hidden ? `Hidden from learners${done > 1 ? ` (${done})` : ''}.` : `Shown to learners${done > 1 ? ` (${done})` : ''}.`);
    return { done, queued, failed };
  };

  // The quiz files section saves its own changes; these keep the list in step.
  const putQuizFile = useCallback((item) => setQuizFiles((prev) => [...prev.filter((q) => q.id !== item.id), item]), []);
  const dropQuizFile = useCallback((id) => setQuizFiles((prev) => prev.filter((q) => q.id !== id)), []);

  // --- UNIFIED UPLOAD WITH COMPRESSION ---
  const uploadAndCommitMaterial = async (file, customTitle) => {
    if (!file) return;

    if (file.type.includes('video')) {
        toast.error("Video uploads are restricted. Please use YouTube or Drive links instead.");
        return;
    }

    setIsUploading(true);
    let fileToUpload = file;

    if (file.type.includes('image')) {
        try {
            const options = { maxSizeMB: 0.5, maxWidthOrHeight: 1920, useWebWorker: true };
            const { default: imageCompression } = await import('browser-image-compression');
            fileToUpload = await imageCompression(file, options);
        } catch (err) {
            console.warn("Compression failed, using original.", err);
        }
    }

    const cleanTitle = customTitle || fileToUpload.name.split('.')[0];
    let uploadTask;
    let getDownloadURL;
    try {
      const kit = await storageKit();
      getDownloadURL = kit.getDownloadURL;
      const storageRef = kit.ref(kit.getStorage(app), `board_materials/${currentUser.uid}/${Date.now()}_${fileToUpload.name}`);
      uploadTask = kit.uploadBytesResumable(storageRef, fileToUpload);
    } catch (err) {
      console.error('Upload didn’t start:', err);
      toast.error('Couldn’t start the upload. Check your connection and try again.');
      setIsUploading(false);
      return;
    }

    // Resolves when it's all over, so the panel stays open with "Uploading…".
    await new Promise((resolve) => uploadTask.on('state_changed',
      () => {}, // Tracking progress if necessary
      (error) => {
        console.error("Storage upload failed:", error);
        toast.error(`Upload failed: ${error.message}`);
        setIsUploading(false);
        resolve();
      },
      async () => {
        // Declared outside the try so the catch block can still queue the
        // record if it has a URL to work with (i.e. Storage succeeded and
        // only the PostgreSQL record commit hit the offline/breaker case).
        let downloadURL;
        try {
          downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
          // Persist the Firebase downloadURL to PostgreSQL via the JSON url-branch
          // of POST /upload, then refresh so the material actually appears. (This
          // step was previously a discarded `// Phase 3` TODO — the file reached
          // Storage but was never saved, so nothing showed up in the vault.)
          await commitMaterialLink({
            folderId: toBackendFolderId(currentFolderId),
            name: cleanTitle.trim(),
            type: deriveType(file),
            url: downloadURL,
            storagePath: uploadTask.snapshot.ref.fullPath,
          });
          await fetchContents();
          toast.success(`Uploaded: ${cleanTitle}`);
        } catch (error) {
          // The file is genuinely safe in Storage either way — only the
          // record-commit step can still fail here. On offline, actually
          // queue it (the old toast here CLAIMED "will save when you
          // reconnect" without ever scheduling a retry — the record was
          // simply lost unless the admin manually re-added it).
          if (isOfflineErr(error) && downloadURL) {
            useStore.getState().queuePendingWrite('/api/materials/upload', 'POST', {
              folderId: toBackendFolderId(currentFolderId),
              name: cleanTitle.trim(),
              type: deriveType(file),
              url: downloadURL,
              storagePath: uploadTask.snapshot.ref.fullPath,
            });
            toast('Uploaded to storage — record queued, will save when you reconnect.');
          } else {
            toast.error('Uploaded to storage, but saving the record failed.');
          }
        } finally {
          setIsUploading(false);
          resolve();
        }
      }
    ));
  };

  // --- DRAG AND DROP PHYSICS ---
  const handleDragStart = (e, item, type) => {
    if (!isAdmin) return;
    e.dataTransfer.setData('itemId', item.id);
    e.dataTransfer.setData('itemType', type);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (!isAdmin) return;
    e.dataTransfer.dropEffect = 'move';
    if (dragOverFolderId !== targetId) setDragOverFolderId(targetId);
  };

  const handleDragLeave = () => {
    if (isAdmin) setDragOverFolderId(null);
  };

  const handleDrop = async (e, targetFolderId) => {
    e.preventDefault();
    if (!isAdmin) return;
    setDragOverFolderId(null);
    const itemId = e.dataTransfer.getData('itemId');
    const itemType = e.dataTransfer.getData('itemType');
    if (itemId && itemType) {
      await moveItem(itemId, itemType, targetFolderId);
    }
  };

  return {
    folders, materials, quizFiles, currentFolderId, breadcrumbs, isLoading, loadError, reload: fetchContents, isUploading, dragOverFolderId,
    navigateToFolder, navigateToBreadcrumb, revealFolder, createFolder, uploadAndCommitMaterial, addMaterialRecord,
    deleteItem, renameItem, moveItem, moveItems, setHidden, putQuizFile, dropQuizFile,
    handleDragStart, handleDragOver, handleDragLeave, handleDrop
  };
};