// src/features/board-simulator/battleGrades.js
import { gradeBoardExam, mainSubject, toDisplaySubject, WEAK_TOPIC_ACCURACY, TIME_SINK_MS } from '@ree/shared';

/**
 * The topics of one sitting under the weak mark, from its per-topic tallies
 * (`{ [topic]: { t: asked, c: right } }`). A mock and a battle both list them.
 */
export const weakTopicsOf = (topicBreakdown) => Object.entries(topicBreakdown || {})
  .filter(([, d]) => d.t > 0 && (d.c / d.t) < WEAK_TOPIC_ACCURACY)
  .map(([topic]) => topic);

/**
 * An assigned exam's per-subject scores: the whole score under its one subject.
 * The server records it the same way (examHistory.underOneSubject).
 */
export const oneSubjectScores = (questions, score) => ({ Math: null, ESAS: null, EE: null, [toDisplaySubject(mainSubject(questions))]: score });

// Post-battle grading: battles run with sanitized questions (no answer keys),
// so the full diagnostics can only be computed once the server reveals the
// key at battle-complete. Pure function — unit-tested without React.

// `questions` are the session's mapped questions (userAnswer/userConf baked in
// at submit). `answerKey` is { [questionId]: answer } and `explanationKey` is
// { [questionId]: fixedExplanation }, both revealed by the server at
// battle-complete (sanitization strips them during play). `oneSubject`: a
// battle on an assigned exam.
export function computeBattleDiagnostics({ questions, answerKey, explanationKey = {}, timeSpentPerQuestion = {}, timeTakenSecs = 0, oneSubject = false }) {
  let correct = 0;
  const subjBreakdown = { Math: { c: 0, t: 0 }, ESAS: { c: 0, t: 0 }, EE: { c: 0, t: 0 } };
  const topicBreakdown = {};

  const mappedQuestions = (questions || []).map((q) => {
    const answer = answerKey?.[q.id] ?? q.answer ?? null;
    const isCorrect = q.userAnswer != null && q.userAnswer === answer;
    if (isCorrect) correct++;

    const sKey = toDisplaySubject(q.subject);
    if (subjBreakdown[sKey]) {
      subjBreakdown[sKey].t += 1;
      if (isCorrect) subjBreakdown[sKey].c += 1;
    }

    if (!topicBreakdown[q.subtopic]) topicBreakdown[q.subtopic] = { t: 0, c: 0 };
    topicBreakdown[q.subtopic].t += 1;
    if (isCorrect) topicBreakdown[q.subtopic].c += 1;

    const fixedExplanation = explanationKey?.[q.id] ?? q.fixedExplanation ?? null;
    return {
      ...q,
      answer,
      fixedExplanation,
      // `explanation` alias kept in sync — some review surfaces read it.
      explanation: fixedExplanation ?? q.explanation ?? null,
    };
  });

  const totalItems = mappedQuestions.length;
  const score = totalItems > 0 ? Math.round((correct / totalItems) * 100) : 0;

  const spread = {
    Math: subjBreakdown.Math.t > 0 ? Math.round((subjBreakdown.Math.c / subjBreakdown.Math.t) * 100) : null,
    ESAS: subjBreakdown.ESAS.t > 0 ? Math.round((subjBreakdown.ESAS.c / subjBreakdown.ESAS.t) * 100) : null,
    EE: subjBreakdown.EE.t > 0 ? Math.round((subjBreakdown.EE.c / subjBreakdown.EE.t) * 100) : null,
  };

  const subjectScores = oneSubject ? oneSubjectScores(mappedQuestions, score) : spread;

  // ONE definition, shared with the API (@ree/shared): the WEIGHTED general
  // average plus the subject floor. `score` stays the raw share correct.
  const { generalAverage, verdict } = gradeBoardExam(subjectScores);
  const weakTopics = weakTopicsOf(topicBreakdown);

  return {
    mappedQuestions,
    diagnostics: {
      score,
      generalAverage,
      verdict,
      timeTakenSecs,
      subjectScores,
      weakTopics,
      // With each topic's subject, so a weak topic opens a drill on it.
      weakTopicDetails: weakTopics.map((topic) => ({ topic, subject: mappedQuestions.find((q) => q.subtopic === topic)?.subject || null })),
      totalItems,
      correctItems: correct,
      unansweredItems: mappedQuestions.filter((q) => q.userAnswer == null).length,
      pacingItems: mappedQuestions.map((q, idx) => ({
        order: idx + 1,
        subject: q.subject,
        timeSpentMs: Math.round(timeSpentPerQuestion[idx]) || 0,
        isCorrect: q.userAnswer != null && q.userAnswer === q.answer,
        text: q.text || q.question,
      })),
      chronoAnomalies: mappedQuestions.filter((_, idx) => (timeSpentPerQuestion[idx] || 0) > TIME_SINK_MS),
      // Confidently WRONG — an unanswered item is a miss, not a blind spot.
      blindSpots: mappedQuestions.filter((q) => q.userAnswer != null && q.userConf === 'HIGH' && q.userAnswer !== q.answer),
    },
  };
}
