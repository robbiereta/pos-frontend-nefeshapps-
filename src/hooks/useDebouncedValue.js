import { useEffect, useState } from 'react';

// La búsqueda de los listados viaja al servidor: sin debounce se dispararía un
// request por tecla. 300ms es el mismo plazo que ya usa QuickAddProductModal.
export default function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
