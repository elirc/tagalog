"use client";

import { useState } from "react";
import type { FillBlankExercise } from "@aral/core";
import { ExercisePrompt } from "./ExercisePrompt";
import { useOptionKeys } from "./useOptionKeys";

const NO_OPTIONS: string[] = [];

export function FillBlankView({
  exercise,
  onAnswerChange,
  disabled,
  onSubmit,
}: {
  exercise: FillBlankExercise;
  onAnswerChange: (answer: string | null) => void;
  disabled: boolean;
  /** invoked on Enter in the free-text input, so typing flows straight to Check */
  onSubmit?: () => void;
}) {
  const [value, setValue] = useState<string>("");
  const [before, after] = exercise.sentence.split("___");

  const update = (v: string) => {
    setValue(v);
    onAnswerChange(v.trim() ? v : null);
  };

  // only the options variant has anything to number; the free-text one leaves
  // digits to the input (they are legitimate characters to type there)
  useOptionKeys(exercise.options ?? NO_OPTIONS, disabled, update);

  return (
    <div>
      <ExercisePrompt audio={exercise.audio}>
        {before}
        <span className="blank-slot" aria-hidden>
          {value || "    "}
        </span>
        {after}
      </ExercisePrompt>
      {exercise.translation && <p className="exercise-hint">“{exercise.translation}”</p>}
      {exercise.hint && <p className="exercise-hint">{exercise.hint}</p>}

      {exercise.options ? (
        <div className="word-bank" role="group" aria-label="word options">
          {exercise.options.map((opt, i) => (
            <button
              key={opt}
              type="button"
              className={`word-chip${value === opt ? " selected" : ""}`}
              aria-pressed={value === opt}
              disabled={disabled}
              onClick={() => update(opt)}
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
      ) : (
        <input
          className="blank-input"
          value={value}
          disabled={disabled}
          placeholder="Type the missing word"
          aria-label="the missing word"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && value.trim() && !disabled) onSubmit?.();
          }}
        />
      )}
    </div>
  );
}
