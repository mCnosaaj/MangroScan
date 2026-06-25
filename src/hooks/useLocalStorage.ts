import { useEffect, useState } from "react";
import { storageService } from "../services/storageService";

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [storedValue, setStoredValue] = useState<T>(() =>
    storageService.read(key, initialValue),
  );

  useEffect(() => {
    storageService.write(key, storedValue);
  }, [key, storedValue]);

  return [storedValue, setStoredValue];
}
