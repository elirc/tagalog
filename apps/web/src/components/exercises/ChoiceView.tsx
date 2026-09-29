"use client";

import { useMemo, useState } from "react";
import { seededShuffle, stringSeed, type ChoiceExercise } from "@aral/core";
import { ExercisePrompt } from "./ExercisePrompt";
import { useOptionKeys } from "./useOptionKeys";

export function ChoiceView({
  exercise,
  onAnswerChange,
  disabled,
}: {
  exercise: ChoiceExercise;
  onAnswerChange: (answer: string | null) => void;
  disabled: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  // stable shuffle so options don't jump around between renders or retries
  const options = useMemo(
    () => seededShuffle([exercise.answer, ...exercise.distractors], stringSeed(exercise.id + exercise.prompt)),
    [exercise],
  );

  const select = (opt: string) => {
    setSelected(opt);
    onAnswerChange(opt);
  };

  useOptionKeys(options, disabled, select);

  return (
    <div>
      <ExercisePrompt audio={exercise.audio} hint={exercise.hint}>
        {exercise.prompt}
      </ExercisePrompt>
      <div className="choice-list" role="group" aria-label="answer choices">
        {options.map((opt, i) => (
          <button
            key={opt}
            type="button"
            className={`choice-btn${selected === opt ? " selected" : ""}`}
            aria-pressed={selected === opt}
            disabled={disabled}
            onClick={() => select(opt)}
          >
            {i < 9 && (
              <span className="kbd" aria-hidden>
                {i + 1}
              </span>
            )}
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
