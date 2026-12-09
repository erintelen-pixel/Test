import { useLayoutEffect, useRef } from 'react';

/** Ref, der immer den zuletzt gerenderten Wert hält (für Event-Handler und Callbacks). */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
