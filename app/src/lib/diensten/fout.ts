// DienstFout (API 1 point 5): the only errors the services throw.
import type { DienstFout, DienstFoutCode } from './typen';

export function dienstFout(code: DienstFoutCode, bericht: string): DienstFout {
  const fout = new Error(bericht) as DienstFout;
  fout.name = 'DienstFout';
  fout.code = code;
  return fout;
}

export const isDienstFout = (e: unknown): e is DienstFout =>
  e instanceof Error && e.name === 'DienstFout' && typeof (e as Partial<DienstFout>).code === 'string';
