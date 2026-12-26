// What a finished mock comes to, from its questions and what was picked: the attempts to record,
// how the sitting is described to the server, and its results. Pure.
import { boardPaceSeconds, gradeBoardExam, OPTION_ORDER_VERSION, TIME_SINK_MS, toDisplaySubject } from '@ree/shared';
import { confidenceField } from '../../utils/confidence';
import { oneSubjectScores, weakTopicsOf } from './battleGrades';

// No confidence picked, or no answer, is UNRATED. A blank was once HIGH, a "confidently wrong" blind spot.
const confidenceFor = (answer, picked) => (answer != null ? (picked || 'UNRATED') : 'UNRATED');

/** A battle's answers as locked in: no key yet, so nothing is graded here. */
export function lockIn({ questions: finalQs, answers: finalAns, confidences: finalConf, timeSpent }) {
  const mappedQuestions = finalQs.map((q, idx) => ({
      ...q, userAnswer: finalAns[idx] ?? null, userConf: confidenceFor(finalAns[idx], finalConf[idx])
  }));
  const pendingAttempts = finalQs.map((q, idx) => ({
      questionId: q.id,
      userAnswer: finalAns[idx] ?? null,
      ...confidenceField(confidenceFor(finalAns[idx], finalConf[idx])),
      timeSpentMs: Math.round(timeSpent[idx]) || 0,
  })).filter((a) => a.questionId);
  return { mappedQuestions, pendingAttempts };
}

/** Graded on the device: { correct, subjBreakdown, topicBreakdown, attemptsPayload }. The server grades again. */
export function gradeSitting({ questions: finalQs, answers: finalAns, confidences: finalConf, timeSpent, sessionId }) {
  let correct = 0;
  const subjBreakdown = { Math: {c:0, t:0}, ESAS: {c:0, t:0}, EE: {c:0, t:0} };
  const topicBreakdown = {};

  const attemptsPayload = finalQs.map((q, idx) => {
      const isCorrect = finalAns[idx] === q.answer;
      if (isCorrect) correct++;

      let sKey = toDisplaySubject(q.subject);
      if (subjBreakdown[sKey]) {
          subjBreakdown[sKey].t += 1;
          if (isCorrect) subjBreakdown[sKey].c += 1;
      }

      if (!topicBreakdown[q.subtopic]) topicBreakdown[q.subtopic] = { t:0, c:0 };
      topicBreakdown[q.subtopic].t += 1;
      if (isCorrect) topicBreakdown[q.subtopic].c += 1;

      return {
          questionId: q.id, subject: q.subject, subtopic: q.subtopic,
          isCorrect: isCorrect, ...confidenceField(confidenceFor(finalAns[idx], finalConf[idx])),
          // Send the selected option so the server re-grades against its own
          // answer key — offline client grading is never trusted for stats.
          // Omitted (not null) when unanswered — schema userAnswer is optional string.
          ...(finalAns[idx] != null ? { userAnswer: finalAns[idx] } : { blank: true }),
          // Where it sat in this sitting, for the sitting review's order.
          itemIndex: idx,
          // `timeSpent[idx]` is ALREADY milliseconds (accumulated as
          // Date.now() - lastActiveTime). The old `* 1000` inflated it 1000×,
          // so every attempt recorded ~hours and poisoned the per-question
          // time averages / Speed Mapping. Send the raw ms; 10s fallback.
          // 0, not a fabricated 10000. A missing timing is missing data;
          // the server's plausibility band already excludes sub-500ms
          // values from time aggregates, so 0 is correctly ignored rather
          // than silently inventing a 10-second answer.
          timeSpentMs: Math.round(timeSpent[idx]) || 0,
          clientAttemptId: `${sessionId}:${q.id}`,
      };
  });
  return { correct, subjBreakdown, topicBreakdown, attemptsPayload };
}

/** What the server is told about the sitting when it closes it. */
export function examMetaOf({ config, sessionId, sittingId, isFullBoard, sectionMarkedIds, bankedSections = [] }) {
  const isRetake = config.source === 'retake';
  // A full board finalises once, after its last section, so it sends
  // the marks of every section.
  const markedIds = isFullBoard
      ? Array.from(new Set([...bankedSections.flatMap((sec) => sec?.markedQuestionIds || []), ...sectionMarkedIds]))
      : sectionMarkedIds;
  return {
      kind: isFullBoard ? 'full-board' : isRetake ? (['mistakes', 'assigned'].includes(config.retake?.kind) ? config.retake.kind : config.retake?.kind === 'part' ? 'custom' : 'retake') : config.mode === 'blended' ? 'blended' : (config.isPrcStandard ? 'subject' : 'custom'),
      isPrcStandard: !!config.isPrcStandard,
      targetSubject: isFullBoard ? 'Full board' : String(config.subject || '').slice(0, 32),
      ...(markedIds.length > 0 ? { markedQuestionIds: markedIds.slice(0, 1000) } : {}),
      // The server tags the sitting with the exam once its answers prove it.
      ...(isRetake && config.retake?.assignedExamId ? { assignedExamId: config.retake.assignedExamId } : {}),
      // The choices were shown in the order keyed on this id, so the
      // review shows them that way.
      ...(sittingId && sittingId === sessionId ? { optionOrder: OPTION_ORDER_VERSION } : {}),
  };
}

/** { score, verdict, mappedQuestions, diagnostics } for the results screen. */
export function sittingResults({ config, questions: finalQs, answers: finalAns, confidences: finalConf, timeSpent, graded, timeTakenActual, timedOut, sessionId }) {
  const { correct, subjBreakdown, topicBreakdown } = graded;
  const score = Math.round((correct / finalQs.length) * 100);

  // Computed BEFORE the verdict now: the PRC rule needs the per-subject
  // spread, not just the average. Subjects the exam never asked about stay
  // null and are left UNRATED rather than scored as zero.
  const spread = {
      Math: subjBreakdown.Math.t > 0 ? Math.round((subjBreakdown.Math.c / subjBreakdown.Math.t) * 100) : null,
      ESAS: subjBreakdown.ESAS.t > 0 ? Math.round((subjBreakdown.ESAS.c / subjBreakdown.ESAS.t) * 100) : null,
      EE: subjBreakdown.EE.t > 0 ? Math.round((subjBreakdown.EE.c / subjBreakdown.EE.t) * 100) : null
  };

  const subjectScores = ['assigned', 'part'].includes(config.retake?.kind) ? oneSubjectScores(finalQs, score) : spread;

  // ONE definition, shared with the API (@ree/shared): the PRC general
  // WEIGHTED average (25/30/45) plus the 50% subject floor. `score` stays
  // the raw share correct; the verdict used to be judged on it as though
  // it were the weighted average, which it is only when the item counts
  // happen to sit in exact syllabus proportion.
  const { generalAverage, verdict } = gradeBoardExam(subjectScores);

  const mappedQuestions = finalQs.map((q, idx) => ({
      ...q,
      userAnswer: finalAns[idx] || null,
      userConf: finalAns[idx] != null ? confidenceFor(finalAns[idx], finalConf[idx]) : null,
  }));

  const weakTopics = weakTopicsOf(topicBreakdown);
  const diagnostics = {
      score, generalAverage, verdict, timeTakenSecs: timeTakenActual, subjectScores, timedOut,
      weakTopics,
      // With each topic's subject, so a weak topic opens a drill on it.
      weakTopicDetails: weakTopics.map((topic) => ({ topic, subject: finalQs.find((q) => q.subtopic === topic)?.subject || null })),
      totalItems: finalQs.length, correctItems: correct,
      unansweredItems: finalQs.filter((_, idx) => finalAns[idx] == null).length,
      sessionId,
      pacingItems: finalQs.map((q, idx) => ({
          order: idx + 1, subject: q.subject, timeSpentMs: Math.round(timeSpent[idx]) || 0,
          isCorrect: finalAns[idx] === q.answer, text: q.text || q.question,
      })),
      // Over the board's pace for the item's subject (Mathematics 180 s,
      // ESAS 144 s, EE 216 s); it was a flat three minutes for all three.
      chronoAnomalies: mappedQuestions.filter((q, idx) => (timeSpent[idx] || 0) > (boardPaceSeconds(q.subject) || TIME_SINK_MS / 1000) * 1000),
      // Confidently WRONG. A blank is a miss, not a blind spot.
      blindSpots: mappedQuestions.filter((q) => q.userAnswer != null && q.userConf === 'HIGH' && q.userAnswer !== q.answer)
  };
  return { score, verdict, mappedQuestions, diagnostics };
}
