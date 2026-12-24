// src/features/materials/CloudVaultTab.jsx
//
// Library › Handouts: folders, files (PDFs, images, video, audio, links) and the
// shared quiz files, in one tree. Learners browse, search and open; admins also
// organise, moving one item or a selection through the Move sheet. A failed load
// shows an error with Try again and offline says so — both used to read "This
// folder is empty" — and the first load has a skeleton.
//
// Hidden handouts (2026-11-17): the admin can hide a folder or a file from
// learners instead of deleting it. Hidden items stay in the admin's view,
// marked, with Show to learners; inside a hidden folder a note says so; and
// "View as a learner" previews what learners get.
//
// Links (2026-11-18): a pasted link is read as what it is (handoutLink.js). A
// Drive folder lists its files in the app, a Google file shows its preview,
// YouTube plays, and any other website opens in the browser.
import React, { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useFileManager } from './useFileManager';
import { Badge, Button, Card, EmptyState, FormField, Grid, IconChip, Input, Modal, Select, Skeleton, StickyToolbar } from '../../components/ui';
import { FolderOpen, FolderInput, FileAudio, FileImage, FileText, FileType, FileUp, Globe, Pencil, Plus, SquareCheck, Video, Trash2, Eye, EyeOff, ExternalLink, Search, TriangleAlert, CloudOff } from '../../components/ui/icons';
import { hiddenBy, forLearner } from './handoutVisibility';
import { lazy } from '../../utils/lazyWithRetry';
import { byName, readSort, sortItems, writeSort } from './sortNames';
import { marksSince, newSince, seeHandouts } from './handoutsSeen';
import { forgetMissingHandout, readRecentHandouts, rememberHandout } from './recentHandouts';
import SaveOffline from './SaveOffline';
import { useMyFiles } from '../my-files/filesStore';
import { linkHint, linkHost, readHandoutLink } from './handoutLink';

// Actions on a tile: in view on a phone, on hover or keyboard focus otherwise.
const TILE_ACTIONS = 'flex items-center opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity bg-surface2/80 backdrop-blur rounded-[var(--radius-sm)] p-1';
const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const contentsLine = (files, quizzes) => [plural(files, 'file'), quizzes > 0 && plural(quizzes, 'quiz file')].filter(Boolean).join(' · ');

const MoveSheet = lazy(() => import('./MoveSheet'));
const AdminQuizFiles = lazy(() => import('../shared-quizzes/AdminQuizFiles'));
const FolderQuizzes = lazy(() => import('../shared-quizzes/FolderQuizzes'));

// A file's kind, as an icon with its name: it was a text badge in a mono font.
const KINDS = {
  pdf: { icon: FileText, label: 'PDF', tone: 'accent' },
  image: { icon: FileImage, label: 'Image', tone: 'amber' },
  audio: { icon: FileAudio, label: 'Audio', tone: 'signal' },
  video: { icon: Video, label: 'Video', tone: 'danger' },
  folder: { icon: FolderOpen, label: 'Drive folder', tone: 'signal' },
  doc: { icon: FileText, label: 'Google file', tone: 'accent' },
  link: { icon: Globe, label: 'Website', tone: 'success' },
};
const kindOf = (type) => KINDS[type] || { icon: FileType, label: type === 'file' || !type ? 'File' : type, tone: 'muted' };
const keyOf = (type, id) => `${type}:${id}`;

// "Hidden" on a tile, and why: hidden itself, or inside a hidden folder.
function HiddenBadge({ by }) {
  return (
    <Badge tone="amber" className="inline-flex items-center gap-1 max-w-full">
      <EyeOff size={12} strokeWidth={1.75} aria-hidden="true" />
      <span className="truncate">{by ? `Hidden with ${by}` : 'Hidden from learners'}</span>
    </Badge>
  );
}
const CHECKBOX = 'size-5 shrink-0 accent-[var(--accent)] cursor-pointer';

export default function CloudVaultTab({ currentUser, isAdmin, onViewMaterial, openMaterialId = null }) {
  const [sortBy, setSortBy] = useState(readSort);
  const headingRef = useRef(null); // the path goes at the top folder; the keyboard's place moves here
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search).trim().toLowerCase();
  const uid = currentUser?.uid;
  const [recentIds, setRecentIds] = useState(() => readRecentHandouts(uid));
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isAddingMaterial, setIsAddingMaterial] = useState(false);
  const [uploadMode, setUploadMode] = useState('local');
  const [newMaterial, setNewMaterial] = useState({ name: '', url: '', type: 'pdf' });
  const [editingItem, setEditingItem] = useState({ id: null, type: null, newName: '' });
  // Admin: picking several to move at once, and what the Move sheet is moving.
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Map());
  const [moving, setMoving] = useState(null);
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null, type: null, name: '' });
  // Admin: preview the handouts as a learner sees them, hidden ones left out.
  const [asLearner, setAsLearner] = useState(false);

  const {
    folders: allFolders, materials: allMaterials, quizFiles: allQuizzes = [], currentFolderId, breadcrumbs, isLoading, loadError, reload, isUploading, dragOverFolderId,
    navigateToFolder, navigateToBreadcrumb, revealFolder, createFolder, uploadAndCommitMaterial, addMaterialRecord,
    deleteItem, renameItem, moveItems, setHidden, putQuizFile, dropQuizFile,
    handleDragStart, handleDragOver, handleDragLeave, handleDrop
  } = useFileManager(currentUser, isAdmin);
  // Learners only ever see what's shown; the server already leaves the rest
  // out for them, and this keeps an admin's Library view the same.
  const managing = isAdmin && !asLearner;
  const { folders, materials, quizFiles } = useMemo(
    () => (managing
      ? { folders: allFolders, materials: allMaterials, quizFiles: allQuizzes }
      : forLearner({ folders: allFolders, materials: allMaterials, quizFiles: allQuizzes })),
    [managing, allFolders, allMaterials, allQuizzes],
  );
  const hiddenMap = useMemo(() => hiddenBy(allFolders), [allFolders]);
  // Why a tile is hidden: null (shown), '' (hidden itself) or the hiding folder's name.
  const hiddenReason = (type, item) => {
    if (type === 'material') {
      if (item.hidden) return '';
      const by = item.folderId && hiddenMap.get(item.folderId);
      return by ? by.name : null;
    }
    const by = hiddenMap.get(item.id);
    if (!by) return null;
    return by.id === item.id ? '' : by.name;
  };
  const hiddenHere = managing && currentFolderId !== 'root' ? hiddenMap.get(currentFolderId) : null;
  const hiddenCount = allFolders.filter((f) => f.hidden).length + allMaterials.filter((m) => m.hidden).length;
  const { files: deviceFiles } = useMyFiles(uid);
  const savedHandouts = deviceFiles.filter((f) => f.source?.kind === 'handout');
  const savedIds = new Set(savedHandouts.map((f) => f.source.materialId));

  // A handout named in the URL (a reload, a shared link) opens once the list
  // has it.
  useEffect(() => {
    if (!openMaterialId) return;
    const m = materials.find((x) => String(x.id) === String(openMaterialId));
    if (m) {
      onViewMaterial(m);
      // Opened from the Library's front page, its search or a shared link.
      if (m.type !== 'link') rememberHandout(uid, m.id, m.name);
      if ((m.folderId || 'root') !== currentFolderId) revealFolder(m.folderId || 'root');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openMaterialId, materials]);

  const openFile = (m) => {
    setRecentIds(rememberHandout(uid, m.id, m.type === 'link' ? null : m.name));
    // A website can't show inside the app: it opens in the browser.
    if (m.type === 'link') window.open(m.url, '_blank', 'noopener,noreferrer');
    else onViewMaterial(m);
  };

  // A folder's parent chain as "Machines / Transformers", for a search result.
  const folderPath = useMemo(() => {
    const byId = new Map(folders.map((f) => [f.id, f]));
    return (id) => {
      const names = [];
      const seen = new Set();
      for (let f = byId.get(id); f && !seen.has(f.id); f = byId.get(f.parentId)) {
        seen.add(f.id);
        names.unshift(f.name);
      }
      return names.join(' / ');
    };
  }, [folders]);

  // Learners: what has come since the last visit, marked and listed first.
  // Not while a handout opened from elsewhere covers the list: the others aren't seen yet.
  useEffect(() => {
    if (isAdmin || materials.length === 0) return;
    forgetMissingHandout(uid, new Set(materials.map((m) => m.id)));
    if (!openMaterialId) seeHandouts(uid, materials);
  }, [isAdmin, materials, openMaterialId, uid]);
  const fresh = isAdmin ? [] : newSince(materials, marksSince(uid));
  const freshIds = new Set(fresh.map((m) => m.id));

  const recentFiles = recentIds.map((id) => materials.find((m) => m.id === id)).filter(Boolean);

  const isSelected = (type, item) => selected.has(keyOf(type, item.id));
  const toggle = (type, item) => setSelected((prev) => {
    const next = new Map(prev);
    if (next.has(keyOf(type, item.id))) next.delete(keyOf(type, item.id));
    else next.set(keyOf(type, item.id), { id: item.id, type });
    return next;
  });
  const stopSelecting = () => { setSelecting(false); setSelected(new Map()); };
  const startMove = (items, e) => {
    e?.stopPropagation();
    if (isAdmin && items.length > 0) setMoving(items);
  };
  const finishMove = async (target) => {
    await moveItems(moving, target);
    setMoving(null);
    stopSelecting();
  };

  const handleLocalFileUpload = async (e) => {
    if (!isAdmin) return;
    const file = e.target.files[0];
    if (!file) return;

    await uploadAndCommitMaterial(file, newMaterial.name);
    setNewMaterial({ name: '', url: '', type: 'pdf' });
    setIsAddingMaterial(false);
  };

  const handleCreateFolderClick = async () => {
    if (!isAdmin || !newFolderName.trim()) return;
    await createFolder(newFolderName.trim());
    setNewFolderName('');
    setIsCreatingFolder(false);
  };

  // What the pasted link is (a site, YouTube, a Drive file or folder), so the
  // admin sees how learners will get it before adding it.
  const pastedLink = readHandoutLink(newMaterial.url);
  const handleAddMaterialClick = async () => {
    if (!isAdmin || !newMaterial.name.trim() || !pastedLink) return;
    await addMaterialRecord({ name: newMaterial.name.trim(), url: pastedLink.url, type: pastedLink.type });
    setNewMaterial({ name: '', url: '', type: 'pdf' });
    setIsAddingMaterial(false);
  };

  // Deleting a folder now genuinely cascades its whole subtree (server-side
  // FK, see materialRoutes), so the confirmation should say so — counted
  // client-side from the already-fetched flat lists, same shape the backend
  // walks. Materials-only deletes have nothing to count.
  const countSubtree = (folderId) => {
    const folderIds = new Set([folderId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const f of folders) {
        if (f.parentId && folderIds.has(f.parentId) && !folderIds.has(f.id)) {
          folderIds.add(f.id);
          grew = true;
        }
      }
    }
    const nestedFolders = folderIds.size - 1;
    const containedMaterials = materials.filter((m) => folderIds.has(m.folderId || 'root')).length;
    const containedQuizzes = quizFiles.filter((q) => folderIds.has(q.folderId || 'root')).length;
    return { nestedFolders, containedMaterials, containedQuizzes };
  };

  const confirmDelete = (id, type, name, alreadyHidden = false) => {
    if (!isAdmin) return;
    setDeleteModal({ isOpen: true, id, type, name, alreadyHidden, ...(type === 'folder' ? countSubtree(id) : {}) });
  };
  const closeDelete = () => setDeleteModal({ isOpen: false, id: null, type: null, name: '' });
  // Keep it, out of learners' sight: the owner's usual reason for deleting.
  const hideInstead = async () => {
    await setHidden([{ id: deleteModal.id, type: deleteModal.type === 'folder' ? 'folder' : 'material' }], true);
    closeDelete();
  };

  const executeDeleteClick = async () => {
    if (!isAdmin) return;
    await deleteItem(deleteModal.id, deleteModal.type === 'folder');
    setDeleteModal({ isOpen: false, id: null, type: null, name: '' });
  };

  const initiateRename = (item, type, e) => {
    e.stopPropagation();
    if (!isAdmin) return;
    setEditingItem({ id: item.id, type, newName: item.name });
  };

  const executeRenameClick = async (e) => {
    if (e) e.stopPropagation();
    if (!isAdmin || !editingItem.id || !editingItem.newName.trim()) {
      setEditingItem({ id: null, type: null, newName: '' });
      return;
    }
    await renameItem(editingItem.id, editingItem.type === 'folder', editingItem.newName.trim());
    setEditingItem({ id: null, type: null, newName: '' });
  };

  const handleRenameKeyDown = (e) => {
    if (e.key === 'Enter') executeRenameClick(e);
    if (e.key === 'Escape') setEditingItem({ id: null, type: null, newName: '' });
  };

  // A search looks in every folder; otherwise, what's in this one.
  const matches = (item) => item.name.toLowerCase().includes(query);
  const visibleFolders = folders
    .filter(f => (query ? matches(f) : (f.parentId || 'root') === currentFolderId))
    .sort(byName);
  const visibleMaterials = sortItems(materials.filter(m => (query ? matches(m) : (m.folderId || 'root') === currentFolderId)), sortBy);
  const visibleQuizzes = sortItems(quizFiles.filter(q => (query ? matches(q) : (q.folderId || 'root') === currentFolderId)), sortBy);
  const nothingHere = visibleFolders.length === 0 && visibleMaterials.length === 0 && visibleQuizzes.length === 0;
  const loaded = !(isLoading && folders.length === 0 && materials.length === 0) && !(loadError && folders.length === 0 && materials.length === 0);
  const movingFolders = new Set((moving || []).filter((x) => x.type === 'folder').map((x) => x.id));
  // Folders and files can be hidden; a quiz file follows its folder.
  const hideableItems = [...selected.values()].filter((x) => x.type !== 'quiz');
  const hideable = hideableItems.length > 0;
  const toggleHidden = (type, item, e) => {
    e?.stopPropagation();
    setHidden([{ id: item.id, type }], !item.hidden);
  };

  return (
    <div className="animate-in fade-in flex flex-col gap-6">
      {selecting && isAdmin && (
        <StickyToolbar role="region" aria-label="Selection">
          <p className="text-sm text-textMain font-medium tabular-nums" aria-live="polite">{plural(selected.size, 'item')} selected</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={stopSelecting}>Done</Button>
            <Button size="sm" variant="secondary" disabled={!hideable} onClick={() => setHidden(hideableItems, true).then(stopSelecting)}>
              <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" /> Hide
            </Button>
            <Button size="sm" variant="secondary" disabled={!hideable} onClick={() => setHidden(hideableItems, false).then(stopSelecting)}>
              <Eye size={14} strokeWidth={1.75} aria-hidden="true" /> Show
            </Button>
            <Button size="sm" disabled={selected.size === 0} onClick={() => startMove([...selected.values()])}>
              <FolderInput size={14} strokeWidth={1.75} aria-hidden="true" /> Move…
            </Button>
          </div>
        </StickyToolbar>
      )}

      <div className="flex flex-wrap justify-between items-end border-b border-border2 pb-6 gap-4">
        <div className="min-w-0 flex-1 basis-72">
          {/* The tab already says "Handouts"; the heading stays for screen
              readers' heading list. */}
          <h2 ref={headingRef} tabIndex={-1} className="sr-only">Handouts</h2>
          <p className="text-sm text-muted2">
            {managing
              ? 'Upload and organize handouts. Hide a folder or file to keep it here without learners seeing it.'
              : isAdmin
                ? 'You’re viewing the handouts as a learner sees them: hidden folders and files are left out.'
                : 'Open a folder, then tap a file to read it.'}
          </p>
          {managing && hiddenCount > 0 && (
            <p className="text-xs text-muted2 mt-1 inline-flex items-center gap-1.5">
              <EyeOff size={12} strokeWidth={1.75} aria-hidden="true" /> {plural(hiddenCount, 'item')} hidden from learners
            </p>
          )}
          {/* At the top there is nowhere to go back to, except as the place an admin's
              search result can be dropped. */}
          {(breadcrumbs.length > 1 || (managing && query)) && (
            <div className="flex items-center gap-2 mt-3 font-mono text-xs text-muted2 flex-wrap">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  <button onClick={() => { navigateToBreadcrumb(idx); if (idx === 0) headingRef.current?.focus(); }} onDragOver={(e) => handleDragOver(e, crumb.id)} onDragLeave={handleDragLeave} onDrop={(e) => handleDrop(e, crumb.id)} className={`inline-flex items-center px-2 py-1 pointer-coarse:min-h-11 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${idx === breadcrumbs.length - 1 ? 'text-reeBlue-text font-bold bg-reeBlue/10' : 'hover:bg-surface2 hover:text-textMain'} ${dragOverFolderId === crumb.id ? 'bg-reeBlue/30 border border-reeBlue shadow-lg scale-105' : 'border border-transparent'}`}>
                    {crumb.name}
                  </button>
                  {idx < breadcrumbs.length - 1 && <span className="select-none">/</span>}
                </React.Fragment>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex gap-3 items-end w-full sm:w-auto">
            <FormField label="Search" quietLabel className="flex-1 min-w-0 sm:flex-none sm:w-56">
              <div className="relative">
                <Search size={15} strokeWidth={1.75} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search handouts" className="!pl-9" aria-label="Search handouts" />
              </div>
            </FormField>
            <FormField label="Sort files" quietLabel className="w-36 sm:w-40 shrink-0">
              <Select value={sortBy} onChange={(e) => { setSortBy(e.target.value); writeSort(e.target.value); }}>
                <option value="name">Name (A–Z)</option>
                <option value="date">Newest first</option>
              </Select>
            </FormField>
          </div>
          {isAdmin && (
            <Button variant={asLearner ? 'outline' : 'secondary'} aria-pressed={asLearner} onClick={() => { setAsLearner((v) => !v); stopSelecting(); }}>
              <Eye size={16} strokeWidth={1.75} aria-hidden="true" /> View as a learner
            </Button>
          )}
          {managing && (
            <>
              <Button variant="secondary" aria-pressed={selecting} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}><SquareCheck size={16} strokeWidth={1.75} aria-hidden="true" /> Select</Button>
              <Button variant="secondary" onClick={() => setIsCreatingFolder(true)}><Plus size={16} strokeWidth={1.75} aria-hidden="true" /> Folder</Button>
              <Button onClick={() => setIsAddingMaterial(true)}><Plus size={16} strokeWidth={1.75} aria-hidden="true" /> Add a file or link</Button>
            </>
          )}
        </div>
      </div>

      {hiddenHere && (
        <Card variant="inset" padding="md" role="note" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-textMain inline-flex items-start gap-2 min-w-0">
            <EyeOff size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-0.5 text-[var(--color-reeAmber-text)]" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {hiddenHere.id === currentFolderId
                ? 'Learners can’t see this folder or anything in it.'
                : `Learners can’t see this: “${hiddenHere.name}” is hidden, and everything in it.`}
            </span>
          </p>
          <Button size="sm" variant="secondary" onClick={() => setHidden([{ id: hiddenHere.id, type: 'folder' }], false)}>
            <Eye size={14} strokeWidth={1.75} aria-hidden="true" /> {hiddenHere.id === currentFolderId ? 'Show to learners' : `Show “${hiddenHere.name}”`}
          </Button>
        </Card>
      )}

      {isCreatingFolder && managing && (
        <Card
          padding="md"
          className="flex flex-col sm:flex-row gap-3 items-center shadow-lg animate-in fade-in slide-in-from-top-2"
          style={{ borderColor: 'color-mix(in srgb, var(--color-reeBlue) 40%, transparent)' }}
        >
          <FolderOpen size={20} strokeWidth={1.75} aria-hidden="true" className="hidden sm:block text-[var(--accent-text)]" />
          <Input autoFocus aria-label="New folder name" value={newFolderName} onChange={e => setNewFolderName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleCreateFolderClick(); }} placeholder="Folder name" className="flex-1" />
          <div className="flex gap-2 w-full sm:w-auto">
            <Button className="flex-1 sm:flex-none" onClick={handleCreateFolderClick} disabled={!newFolderName.trim()}>Create</Button>
            <Button className="flex-1 sm:flex-none" variant="secondary" onClick={() => setIsCreatingFolder(false)}>Cancel</Button>
          </div>
        </Card>
      )}

      {isAddingMaterial && managing && (
        <Card padding="md" className="flex flex-col gap-4 shadow-xl animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Add from">
            <Button size="sm" variant={uploadMode === 'local' ? 'outline' : 'ghost'} aria-pressed={uploadMode === 'local'} onClick={() => setUploadMode('local')}>Upload a file</Button>
            <Button size="sm" variant={uploadMode === 'link' ? 'outline' : 'ghost'} aria-pressed={uploadMode === 'link'} onClick={() => setUploadMode('link')}>Add a link</Button>
          </div>


          {uploadMode === 'local' ? (
            <div className="border-2 border-dashed border-border2 rounded-[var(--radius-default)] p-8 text-center hover:bg-surface2 transition-colors relative cursor-pointer">
              <input type="file" aria-label="Choose a file to upload" accept=".pdf,.doc,.docx,image/*,audio/*" onChange={handleLocalFileUpload} disabled={isUploading} className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-wait" />
              <div className="text-sm text-muted2 flex flex-col items-center gap-3" aria-live="polite">
                {isUploading ? (
                  <><span className="telemetry-spinner border-reeBlue border-t-transparent" aria-hidden="true"></span> Uploading…</>
                ) : (
                  <><FileUp size={28} strokeWidth={1.5} aria-hidden="true" className="text-muted" /><span>Choose or drop a file: PDF, Word, image or audio. For video, add a YouTube or Drive link.</span></>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <FormField label="Title">
                <Input value={newMaterial.name} onChange={e => setNewMaterial({...newMaterial, name: e.target.value})} placeholder="e.g. AC circuits lecture" />
              </FormField>
              <FormField
                label="Link"
                hint={linkHint(pastedLink) || 'A website, a YouTube video or playlist, or a Google Drive file or folder.'}
                error={newMaterial.url.trim() && !pastedLink ? 'Paste a web address (http or https).' : undefined}
              >
                <Input type="url" inputMode="url" value={newMaterial.url} onChange={e => setNewMaterial({...newMaterial, url: e.target.value})} placeholder="https://" />
              </FormField>
            </div>
          )}
          
          <div className="flex flex-wrap justify-end gap-3 mt-2 border-t border-border2 pt-4">
            <Button variant="secondary" onClick={() => setIsAddingMaterial(false)}>Cancel</Button>
            {uploadMode === 'link' && (
                <Button onClick={handleAddMaterialClick} disabled={!newMaterial.name.trim() || !pastedLink || isUploading}>Add link</Button>
            )}
          </div>
        </Card>
      )}

      {isLoading && folders.length === 0 && materials.length === 0 ? (
        <Grid kind="cards" role="status" className="@5xl:grid-cols-4">
          <span className="sr-only">Loading the handouts…</span>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[72px] rounded-[var(--radius-lg)]" />)}
        </Grid>
      ) : loadError && folders.length === 0 && materials.length === 0 ? (
        loadError === 'offline' ? (
          savedHandouts.length > 0 ? (
            <section aria-label="Saved handouts" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted2 min-w-0">You’re offline. These are saved on this device. The rest need a connection.</p>
                <Button size="sm" variant="secondary" onClick={reload}>Try again</Button>
              </div>
              <Grid kind="cards" className="@5xl:grid-cols-4">
                {savedHandouts.map((f) => (
                  <Card key={f.id} padding="md" className="flex flex-col gap-3">
                    <div title={f.name} className="font-bold text-sm text-textMain leading-relaxed flex-1 min-w-0 line-clamp-2 [overflow-wrap:anywhere]">{f.name}</div>
                    <Button size="sm" variant="secondary" aria-label={`View ${f.name}`} onClick={() => onViewMaterial({ id: f.source.materialId, name: f.name, type: 'pdf', url: f.source.url })}>View</Button>
                  </Card>
                ))}
              </Grid>
            </section>
          ) : (
            <EmptyState
              icon={CloudOff}
              title="Handouts need a connection"
              description="Reconnect to browse them. A handout you save for offline opens without one."
              action={<Button variant="secondary" onClick={reload}>Try again</Button>}
            />
          )
        ) : (
          <EmptyState
            icon={TriangleAlert}
            title="Couldn't load the handouts"
            description="Something went wrong on our side or the connection dropped."
            action={<Button onClick={reload}>Try again</Button>}
          />
        )
      ) : query && nothingHere ? (
        <EmptyState
          icon={Search}
          title="Nothing matches"
          description={`No handout or folder has "${search.trim()}" in its name.`}
          action={<Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button>}
        />
      ) : nothingHere ? (
        <EmptyState
          icon={FolderOpen}
          title="This folder is empty"
          description={isAdmin ? 'Create a folder, add a file or upload a quiz file below.' : 'Nothing has been added here yet.'}
        />
      ) : (
        <div className="flex flex-col gap-6">
        {!query && currentFolderId === 'root' && fresh.length > 0 && (
          <section aria-label="New since your last visit" className="flex flex-col gap-2">
            <p className="text-eyebrow">New since your last visit · {fresh.length}</p>
            <div className="flex gap-2 flex-wrap">
              {fresh.slice(0, 6).map((m) => (
                <Button key={m.id} size="sm" variant="outline" aria-label={`Open ${m.name}, new`} onClick={() => openFile(m)} className="max-w-full">
                  {React.createElement(kindOf(m.type).icon, { size: 14, strokeWidth: 1.75, 'aria-hidden': true })} <span className="truncate">{m.name}</span>
                </Button>
              ))}
            </div>
            {fresh.length > 6 && <p className="text-xs text-muted2">{fresh.length - 6} more are marked New in their folders.</p>}
          </section>
        )}
        {!query && currentFolderId === 'root' && recentFiles.length > 0 && (
          <section aria-label="Recently opened" className="flex flex-col gap-2">
            <p className="text-eyebrow">Recently opened</p>
            <div className="flex gap-2 flex-wrap">
              {recentFiles.map((m) => (
                <Button key={m.id} size="sm" variant="secondary" aria-label={`Open ${m.name}`} onClick={() => openFile(m)} className="max-w-full">
                  {React.createElement(kindOf(m.type).icon, { size: 14, strokeWidth: 1.75, 'aria-hidden': true })} <span className="truncate">{m.name}</span>
                </Button>
              ))}
            </div>
          </section>
        )}
        {visibleFolders.length > 0 && (
        <section aria-label="Folders" className="flex flex-col gap-2">
        <p className="text-eyebrow">Folders · {visibleFolders.length}</p>
        <Grid kind="cards" className="@5xl:grid-cols-4">
          {visibleFolders.map(f => {
            const isDropTarget = dragOverFolderId === f.id;
            const inside = countSubtree(f.id);
            const hidden = managing ? hiddenReason('folder', f) : null;
            return (
              // A choice card like the rest of the app's. A folder a file is
              // dragged over takes an accent ring (it was a fixed blue border
              // that also scaled the tile up).
              <Card
                key={f.id}
                variant="interactive"
                padding="sm"
                draggable={managing ? "true" : "false"}
                onDragStart={(e) => handleDragStart(e, f, 'folder')}
                onDragOver={(e) => handleDragOver(e, f.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, f.id)}
                onClick={() => (selecting ? toggle('folder', f) : navigateToFolder(f.id, f.name))}
                className={`cursor-pointer flex flex-col gap-2 md:flex-row md:justify-between md:items-start group min-h-[72px] ${
                  isDropTarget ? 'ring-2 ring-[color-mix(in_srgb,var(--accent)_70%,transparent)]' : ''
                }`}
              >
                <div className="flex items-start gap-3 overflow-hidden flex-1 min-w-0 pointer-events-none">
                  {selecting && (
                    <input type="checkbox" aria-label={`Select ${f.name}`} checked={isSelected('folder', f)} onChange={() => toggle('folder', f)} onClick={(e) => e.stopPropagation()} className={`${CHECKBOX} pointer-events-auto mt-0.5`} />
                  )}
                  <FolderOpen size={24} strokeWidth={1.5} aria-hidden="true" className={`group-hover:scale-110 transition-transform shrink-0 ${hidden !== null ? 'text-muted opacity-70' : 'text-[var(--accent-text)] opacity-90'}`} />
                  <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                  {editingItem.id === f.id && editingItem.type === 'folder' ? (
                    <input autoFocus value={editingItem.newName} onChange={(e) => setEditingItem({ ...editingItem, newName: e.target.value })} onBlur={executeRenameClick} onKeyDown={handleRenameKeyDown} onClick={(e) => e.stopPropagation()} className="bg-bg border border-reeBlue text-sm text-textMain px-2 py-1 rounded-[var(--radius-sm)] w-full font-bold pointer-events-auto" />
                  ) : selecting ? (
                    <span title={f.name} className="text-left font-bold text-sm text-textMain line-clamp-2 [overflow-wrap:anywhere] leading-relaxed pt-0.5">
                      {f.name}
                      <span className="block font-normal text-xs text-muted2">{contentsLine(inside.containedMaterials, inside.containedQuizzes)}</span>
                    </span>
                  ) : (
                    <span
                      role="button"
                      tabIndex={0}
                      title={f.name}
                      aria-label={`Open folder ${f.name}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); }
                      }}
                      className="pointer-events-auto text-left font-bold text-sm text-textMain line-clamp-2 [overflow-wrap:anywhere] leading-relaxed pt-0.5 rounded-[var(--radius-sm)] cursor-pointer"
                    >
                      {f.name}
                      <span className="block font-normal text-xs text-muted2">{contentsLine(inside.containedMaterials, inside.containedQuizzes)}</span>
                    </span>
                  )}
                  {hidden !== null && <span><HiddenBadge by={hidden} /></span>}
                  </div>
                </div>
                {managing && !selecting && (
                  <div className={`${TILE_ACTIONS} self-end md:self-auto md:ml-2 shrink-0`}>
                    {!(editingItem.id === f.id && editingItem.type === 'folder') && (
                      <button onClick={(e) => initiateRename(f, 'folder', e)} aria-label="Rename folder" className="touch-target p-1.5 text-muted hover:text-[var(--accent-text)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><Pencil size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                    )}
                    <button onClick={(e) => toggleHidden('folder', f, e)} aria-label={f.hidden ? `Show ${f.name} to learners` : `Hide ${f.name} from learners`} title={f.hidden ? 'Show to learners' : 'Hide from learners'} className="touch-target p-1.5 text-muted hover:text-[var(--color-reeAmber-text)] hover:bg-[color-mix(in_srgb,var(--color-reeAmber)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer">{f.hidden ? <Eye size={14} strokeWidth={1.75} aria-hidden="true" /> : <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" />}</button>
                    <button onClick={(e) => startMove([{ id: f.id, type: 'folder' }], e)} aria-label={`Move ${f.name}`} className="touch-target p-1.5 text-muted hover:text-[var(--accent-signal)] hover:bg-[color-mix(in_srgb,var(--accent-signal)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><FolderInput size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                    <button onClick={(e) => { e.stopPropagation(); confirmDelete(f.id, 'folder', f.name, f.hidden); }} aria-label="Delete folder" className="touch-target p-1.5 text-muted hover:text-[var(--accent-danger)] hover:bg-[color-mix(in_srgb,var(--accent-danger)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                  </div>
                )}
              </Card>
            );
          })}
        </Grid>
        </section>
        )}
        {visibleMaterials.length > 0 && (
        <section aria-label="Files" className="flex flex-col gap-2">
        <p className="text-eyebrow">Files · {visibleMaterials.length}</p>
        <Grid kind="cards" className="@5xl:grid-cols-4">
          {visibleMaterials.map(m => {
            const hidden = managing ? hiddenReason('material', m) : null;
            return (
            <Card
              key={m.id}
              variant="interactive"
              padding="md"
              draggable={managing ? "true" : "false"}
              onDragStart={(e) => handleDragStart(e, m, 'material')}
              onClick={() => { if (selecting) toggle('material', m); else if (editingItem.id !== m.id) openFile(m); }}
              className="flex flex-col justify-between group cursor-pointer"
            >
              <div className="flex justify-between items-start gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-muted2 min-w-0">
                  {selecting && (
                    <input type="checkbox" aria-label={`Select ${m.name}`} checked={isSelected('material', m)} onChange={() => toggle('material', m)} onClick={(e) => e.stopPropagation()} className={CHECKBOX} />
                  )}
                  <IconChip icon={kindOf(m.type).icon} tone={kindOf(m.type).tone} size="sm" />
                  {kindOf(m.type).label}
                </span>
                {freshIds.has(m.id) && <Badge tone="accent">New</Badge>}
                {managing && !selecting && (
                  <div className={`${TILE_ACTIONS} -mt-1 -mr-1`}>
                    {!(editingItem.id === m.id && editingItem.type === 'material') && (
                      <button onClick={(e) => initiateRename(m, 'material', e)} aria-label="Rename file" className="touch-target p-1.5 text-muted hover:text-[var(--accent-signal)] hover:bg-[color-mix(in_srgb,var(--accent-signal)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><Pencil size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                    )}
                    <button onClick={(e) => toggleHidden('material', m, e)} aria-label={m.hidden ? `Show ${m.name} to learners` : `Hide ${m.name} from learners`} title={m.hidden ? 'Show to learners' : 'Hide from learners'} className="touch-target p-1.5 text-muted hover:text-[var(--color-reeAmber-text)] hover:bg-[color-mix(in_srgb,var(--color-reeAmber)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer">{m.hidden ? <Eye size={14} strokeWidth={1.75} aria-hidden="true" /> : <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" />}</button>
                    <button onClick={(e) => startMove([{ id: m.id, type: 'material' }], e)} aria-label={`Move ${m.name}`} className="touch-target p-1.5 text-muted hover:text-[var(--accent-signal)] hover:bg-[color-mix(in_srgb,var(--accent-signal)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><FolderInput size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                    <button onClick={(e) => { e.stopPropagation(); confirmDelete(m.id, 'material', m.name, m.hidden); }} aria-label="Delete file" className="touch-target p-1.5 text-muted hover:text-[var(--accent-danger)] hover:bg-[color-mix(in_srgb,var(--accent-danger)_10%,transparent)] rounded-[var(--radius-sm)] transition-colors cursor-pointer"><Trash2 size={14} strokeWidth={1.75} aria-hidden="true" /></button>
                  </div>
                )}
              </div>
              {editingItem.id === m.id && editingItem.type === 'material' ? (
                <input autoFocus value={editingItem.newName} onChange={(e) => setEditingItem({ ...editingItem, newName: e.target.value })} onBlur={executeRenameClick} onKeyDown={handleRenameKeyDown} onClick={(e) => e.stopPropagation()} className="bg-bg border border-reeCyan text-sm text-textMain px-2 py-1 rounded-[var(--radius-sm)] w-full mt-3 font-bold flex-1" />
              ) : (
                <div title={m.name} className="font-bold text-sm text-textMain mt-3 leading-relaxed flex-1 min-w-0 line-clamp-2 [overflow-wrap:anywhere]">{m.name}</div>
              )}
              {m.type === 'link' && <p className="text-xs text-muted2 mt-1 truncate">{linkHost(m.url)}</p>}
              {hidden !== null && <div className="mt-2"><HiddenBadge by={hidden} /></div>}
              {query && m.folderId && <p className="text-xs text-muted2 mt-1 [overflow-wrap:anywhere]">{folderPath(m.folderId)}</p>}
              <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-border2/50">
                {m.type === 'link' ? (
                  <Button as="a" size="sm" variant="secondary" className="flex-1" href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${m.name} in your browser`} onClick={(e) => { e.stopPropagation(); setRecentIds(rememberHandout(uid, m.id)); }}>
                    <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" /> Open site
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" className="flex-1" onClick={(e) => { e.stopPropagation(); openFile(m); }} aria-label={`View ${m.name}`}>
                    View
                  </Button>
                )}
                <SaveOffline material={m} uid={uid} saved={savedIds.has(m.id)} />
                {m.type !== 'video' && m.type !== 'link' && (
                    <Button as="a" size="icon" variant="secondary" href={m.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${m.name} in a new tab`} onClick={(e) => e.stopPropagation()}>
                      <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                )}
              </div>
            </Card>
            );
          })}
        </Grid>
        </section>
        )}
        {!managing && visibleQuizzes.length > 0 && (
          <Suspense fallback={<Skeleton className="h-24" />}>
            <FolderQuizzes files={visibleQuizzes} whereOf={query ? (q) => (q.folderId ? folderPath(q.folderId) : null) : undefined} />
          </Suspense>
        )}
        </div>
      )}

      {managing && loaded && (
        <Suspense fallback={<Skeleton className="h-24" />}>
          <AdminQuizFiles
            files={visibleQuizzes}
            total={{ count: quizFiles.length, bytes: quizFiles.reduce((sum, q) => sum + (q.sizeBytes || 0), 0) }}
            folderId={currentFolderId}
            hidden={!!hiddenHere}
            onSaved={putQuizFile}
            onDeleted={dropQuizFile}
            selecting={selecting}
            isSelected={(q) => isSelected('quiz', q)}
            onToggle={(q) => toggle('quiz', q)}
            onMove={(q) => startMove([{ id: q.id, type: 'quiz' }])}
          />
        </Suspense>
      )}

      {moving && (
        <Suspense fallback={null}>
          <MoveSheet
            folders={folders}
            rootLabel="Handouts (top level)"
            exclude={movingFolders}
            count={moving.length}
            current={query ? null : currentFolderId}
            onMove={finishMove}
            onClose={() => setMoving(null)}
          />
        </Suspense>
      )}

      <Modal
        open={deleteModal.isOpen}
        onClose={() => setDeleteModal({ isOpen: false, id: null, type: null, name: '' })}
        tone="danger"
        icon={TriangleAlert}
        title={`Delete "${deleteModal.name}"?`}
        footer={
          <>
            <Button variant="secondary" onClick={closeDelete}>Cancel</Button>
            {!deleteModal.alreadyHidden && (
              <Button variant="secondary" onClick={hideInstead}>
                <EyeOff size={14} strokeWidth={1.75} aria-hidden="true" /> Hide instead
              </Button>
            )}
            <Button tone="danger" onClick={executeDeleteClick}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-muted2 leading-relaxed">
          {deleteModal.type === 'folder' && (deleteModal.nestedFolders > 0 || deleteModal.containedMaterials > 0)
            ? `This deletes ${deleteModal.nestedFolders > 0 ? `${deleteModal.nestedFolders} nested folder${deleteModal.nestedFolders === 1 ? '' : 's'}` : ''}${deleteModal.nestedFolders > 0 && deleteModal.containedMaterials > 0 ? ' and ' : ''}${deleteModal.containedMaterials > 0 ? `${deleteModal.containedMaterials} file${deleteModal.containedMaterials === 1 ? '' : 's'}` : ''} inside it too. This can't be undone.`
            : "This can't be undone."}
          {deleteModal.type === 'folder' && deleteModal.containedQuizzes > 0 && ` ${plural(deleteModal.containedQuizzes, 'quiz file')} inside ${deleteModal.containedQuizzes === 1 ? 'moves' : 'move'} to the top level instead.`}
        </p>
        {!deleteModal.alreadyHidden && (
          <p className="text-sm text-muted2 leading-relaxed mt-3">
            To keep it but stop learners seeing it, hide it instead. You can show it again any time.
          </p>
        )}
      </Modal>
    </div>
  );
}