import { useEffect, useState } from 'react'

/**
 * Hora actual que se refresca sola mientras `active` sea true. Solo la usan
 * los componentes que pintan el tiempo, así el resto de la app no se vuelve
 * a dibujar con cada tic del reloj.
 */
export function useNow(active: boolean, everyMs = 250): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [active, everyMs])
  return now
}
