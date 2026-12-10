// Pruebas del hook useLatido con temporizadores falsos: late solo con la pestaña visible y se limpia al desmontar.
// Qué prueba: frontend/src/shared/hooks/useLatido.ts.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLatido } from '../hooks/useLatido';

/** Simula que la pestaña del navegador está oculta o visible (document.visibilityState). */
function ocultarPestana(oculta: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (oculta ? 'hidden' : 'visible'),
  });
}

describe('useLatido (actualización en tiempo real)', () => {
  beforeEach(() => {
    // Reloj falso: permite avanzar el tiempo sin esperar de verdad.
    vi.useFakeTimers();
    ocultarPestana(false);
  });
  afterEach(() => {
    vi.useRealTimers();
    ocultarPestana(false);
  });

  it('late cada intervalo mientras la pestaña está visible', () => {
    const { result } = renderHook(() => useLatido(5000));
    expect(result.current).toBe(0);
    act(() => vi.advanceTimersByTime(5000));
    expect(result.current).toBe(1);
    act(() => vi.advanceTimersByTime(10000));
    expect(result.current).toBe(3);
  });

  it('no consulta con la pestaña oculta y se pone al día al volver', () => {
    const { result } = renderHook(() => useLatido(5000));
    ocultarPestana(true);
    act(() => vi.advanceTimersByTime(20000));
    expect(result.current).toBe(0);

    ocultarPestana(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe(1);
  });

  it('al volver a la ventana actualiza al instante', () => {
    const { result } = renderHook(() => useLatido(5000));
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(result.current).toBe(1);
  });

  it('deja de latir al desmontarse', () => {
    const { result, unmount } = renderHook(() => useLatido(5000));
    unmount();
    act(() => vi.advanceTimersByTime(20000));
    expect(result.current).toBe(0);
  });
});
