// The questions and the time for a mock, from its setup: a past sitting's misses or an assigned
// exam (they come with the config), the question bank, or the AI.
import toast from 'react-hot-toast';
import { apportionItems, boardPaceSeconds, PRC_EXAM_FORMAT, prcSectionSeconds } from '@ree/shared';
import { PRC_TIMES, shortMockSeconds } from '../../config/examStandards';
import { fetchBoardGroups, fetchSyllabusWeights, fetchVaultQuestions } from '../../services/dbQueries';
import { loadAi } from '../../services/loadAi';
import { shuffleArray } from '../../utils/shuffle';
import { isMultiTopic } from '../syllabus/topicPick';
import { groupsForDraw } from './drawModes';
import { applyFocusFilter, boardWeightedSample, deepestGroup, poolLimit, stratifiedSample } from './poolFilters';

/** { pool, timeLimitSecs }; throws, in words for the learner, when there is nothing to sit. */
export async function buildExamPool(config, { dynamicTOS, isOnline }) {
  let pool = [];
  let timeLimitSecs;
  // A PRC subject sitting is that subject's board item count; the blended
  // mock is 100 items split by syllabus weight.
  const totalCount = config.isPrcStandard
      ? (config.mode === 'blended' ? 100 : (PRC_EXAM_FORMAT[config.subject]?.items || 100))
      : (config.count || 20);


  if (config.source === 'retake') {
      // A past sitting's misses (Exams › Past sittings › Review). The
      // questions come with the config, so this works offline; the time is
      // the board's pace for each item's subject.
      pool = Array.isArray(config.retakeQuestions) ? config.retakeQuestions.filter((q) => q?.id) : [];
      // An assigned exam keeps the time its reviewer set.
      timeLimitSecs = config.retake?.timeLimitSecs
          || Math.round(pool.reduce((acc, q) => acc + (boardPaceSeconds(q.subject) || 180), 0));
      if (pool.length === 0) throw new Error("There's nothing to retake from that sitting.");
  } else if (config.source === 'library') {
      // The learner's choice (drawModes); null is an even spread across topics.
      const drawGroups = await groupsForDraw(config, fetchBoardGroups);
      const sample = (filtered, subject, count) => (drawGroups
          ? boardWeightedSample(filtered, subject, count, drawGroups)
          : stratifiedSample(filtered, count));
      // One subject's share of the paper. It asks for what the share needs
      // (poolLimit), and for the old 2,000 only when that came back short
      // or the focus matched nothing in it. Cognitive filter: forgiving
      // matching (poolFilters, shared with the printed paper), so when
      // the focus matches nothing at all the mixed set is used instead.
      const focused = !!config.cognitiveFocus && config.cognitiveFocus !== 'mixed';
      const drawSubject = async (subject, subtopic, count, subtopicId, topics) => {
          if (!(count > 0)) return []; // a subject the blend gives no items
          const draw = async (limit) => {
              const raw = await (subtopicId || topics ? fetchVaultQuestions(subject, subtopic, limit, 'random', { subtopicId, topics }) : fetchVaultQuestions(subject, subtopic, limit));
              const { pool: filtered, fallback } = applyFocusFilter(raw || [], config.cognitiveFocus);
              return { fallback, picked: sample(filtered, subject, count) };
          };
          const limit = poolLimit(count, {
              filtered: focused,
              perTopic: deepestGroup(subject, count, drawGroups),
              topics: topics?.length || (dynamicTOS?.[subject] || []).length,
          });
          let got = await draw(limit);
          if (limit < 2000 && (got.fallback || got.picked.length < count)) got = await draw(2000);
          if (got.fallback) toast("No questions matched that focus, so this mock uses the mixed set.");
          return got.picked;
      };
      if (config.mode === 'blended') {
          // Blend by the PRC syllabus weights (server config, one source of
          // truth shared with the backend sampler); falls back to 25/30/45.
          const w = await fetchSyllabusWeights();
          // Largest-remainder split shared with the server sampler: the
          // counts always sum to totalCount (independent rounding turned a
          // 10-item blend into 3/3/5 = 11).
          const dist = apportionItems(totalCount, w);
          for (const subj of ['Mathematics', 'ESAS', 'EE']) {
              pool = pool.concat(await drawSubject(subj, 'All', dist[subj] || 0));
          }
          timeLimitSecs = config.isPrcStandard ? PRC_TIMES.BLENDED : shortMockSeconds(totalCount, w);
      } else {
          // Direct Deep Fetch
          // A PRC paper covers its whole subject, whatever the setup last held.
          const targetSubtopic = config.isPrcStandard || config.subtopic === 'All' || !config.subtopic ? 'All' : config.subtopic;
          // Stratified so a single-subject sim spans its subtopics rather than
          // collapsing onto the dominant one. (No-op for a pinned subtopic.)
          // One subtopic of that topic, when one was picked (Question.subtopicId).
          const subtopicId = targetSubtopic !== 'All' && config.subtopicId ? config.subtopicId : undefined;
          // Two or more picked topics (2026-11-16), drawn evenly across them.
          const topicSet = !config.isPrcStandard && isMultiTopic(config) ? config.topics : undefined;
          pool = await drawSubject(config.subject, targetSubtopic, totalCount, subtopicId, topicSet);
          // PRC schedule from @ree/shared: Math 5h, ESAS 4h, EE 6h.
          timeLimitSecs = config.isPrcStandard ? (prcSectionSeconds(config.subject) || PRC_TIMES.BLENDED) : totalCount * 120;
      }
  } else {
      if (!isOnline) throw new Error("You're offline. Choose the question bank saved on this device.");
      const subjectTopics = dynamicTOS[config.subject];
      if (!subjectTopics || subjectTopics.length === 0) throw new Error("TOS configuration missing.");

      const { generateQuestionsAI } = await loadAi();
      const aiPromises = [];
      for (let i = 0; i < Math.ceil(totalCount / 3); i++) {
          const subT = subjectTopics[Math.floor(Math.random() * subjectTopics.length)];
          aiPromises.push(generateQuestionsAI(config.subject, subT, false));
      }
      const aiResults = await Promise.all(aiPromises);
      aiResults.forEach(arr => { if (arr) pool = pool.concat(arr); });
      timeLimitSecs = totalCount * 120;
  }

  if (config.source !== 'retake' && pool.length < totalCount && pool.length > 0) {
      toast(`Only ${pool.length} questions were available for this mock.`);
  }
  if (pool.length === 0) throw new Error("No questions match these settings yet.");

  // Shuffled, so a drawn mock is never predictable; an assigned exam
  // keeps the numbered order its reviewer made it in.
  if (!['assigned', 'part'].includes(config.retake?.kind)) pool = shuffleArray(pool);

  // The choices are put in this sitting's order at start (presentOptions).
  return { pool, timeLimitSecs };
}
