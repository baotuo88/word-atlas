const { createEmptyCard, fsrs, Rating } = require("./vendor/ts-fsrs");

const schedulerCache = new Map();

function getScheduler(retention) {
  const value = Number.isFinite(retention) ? Math.max(0.7, Math.min(0.97, retention)) : 0.9;
  if (!schedulerCache.has(value)) {
    schedulerCache.set(value, fsrs({
      request_retention: value,
      enable_fuzz: true,
      enable_short_term: true,
      learning_steps: ["1m", "10m"],
      relearning_steps: ["10m"],
    }));
  }
  return schedulerCache.get(value);
}

function toFsrsCard(value) {
  if (!value) return null;
  return {
    due: new Date(value.due),
    stability: value.stability,
    difficulty: value.difficulty,
    elapsed_days: value.elapsedDays,
    scheduled_days: value.scheduledDays,
    learning_steps: value.learningSteps,
    reps: value.reps,
    lapses: value.lapses,
    state: value.state,
    last_review: value.lastReview ? new Date(value.lastReview) : undefined,
  };
}

function fromFsrsCard(card) {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastReview: card.last_review ? card.last_review.getTime() : 0,
  };
}

function review(previous, grade, now, retention) {
  const card = toFsrsCard(previous) || createEmptyCard(new Date(now));
  const result = getScheduler(retention).next(card, new Date(now), grade).card;
  return fromFsrsCard(result);
}

function gradeFor(correct, elapsedMs, kind, hinted = false) {
  if (!correct) return Rating.Again;
  if (hinted) return Rating.Hard;
  const slow = kind === "spell" ? 20000 : 9000;
  const fast = kind === "spell" ? 6000 : 2500;
  if (elapsedMs > slow) return Rating.Hard;
  if (elapsedMs < fast && kind === "spell") return Rating.Easy;
  return Rating.Good;
}

module.exports = { Rating, gradeFor, review };
