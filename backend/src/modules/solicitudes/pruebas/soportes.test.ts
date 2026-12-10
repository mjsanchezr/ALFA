/**
 * Pruebas unitarias de los soportes: cifrado AES-GCM (dominio/cifrado.ts), detección del tipo por
 * contenido y nombre seguro (dominio/archivos.ts) y los almacenes de archivos en memoria y disco.
 *
 * Qué prueba: backend/src/modules/solicitudes/datos/almacen.ts,
 *   backend/src/modules/solicitudes/dominio/archivos.ts,
 *   backend/src/modules/solicitudes/dominio/cifrado.ts.
 * Diagramas: componentes (33), solicitudes/pruebas (src > modules > solicitudes).
 */

import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AlmacenDisco, AlmacenMemoria } from '../datos/almacen';
import { detectarMime, nombreSeguro } from '../dominio/archivos';
import { Cifrador, sha256 } from '../dominio/cifrado';

describe('CU-01 cifrado de soportes (RNF-03)', () => {
  const cifrador = new Cifrador(randomBytes(32).toString('hex'));
  const contenido = Buffer.from('%PDF-1.4 presupuesto de la clínica');

  it('lo guardado no contiene el texto original y se recupera igual', () => {
    const guardado = cifrador.cifrar(contenido);
    expect(guardado.includes(contenido)).toBe(false);
    expect(cifrador.descifrar(guardado).equals(contenido)).toBe(true);
  });

  it('cada cifrado usa un iv distinto', () => {
    expect(cifrador.cifrar(contenido).equals(cifrador.cifrar(contenido))).toBe(false);
  });

  it('detecta si el archivo guardado fue alterado', () => {
    const guardado = cifrador.cifrar(contenido);
    guardado[guardado.length - 1] ^= 0xff;
    expect(() => cifrador.descifrar(guardado)).toThrow();
  });

  it('no descifra con otra clave ni un formato desconocido', () => {
    const otro = new Cifrador(randomBytes(32).toString('hex'));
    expect(() => otro.descifrar(cifrador.cifrar(contenido))).toThrow();
    expect(() => cifrador.descifrar(Buffer.from('corto'))).toThrow(/Formato/);
  });

  it('exige una clave de 32 bytes y deriva una en desarrollo', () => {
    expect(() => new Cifrador('abcd')).toThrow(/32 bytes/);
    const derivado = Cifrador.desdeEntorno(undefined, 'secreto');
    expect(derivado.descifrar(derivado.cifrar(contenido)).equals(contenido)).toBe(true);
  });

  it('sha256 en hexadecimal de 64 caracteres', () => {
    expect(sha256(contenido)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('CU-01 tipo real del archivo (RF-SOL-03)', () => {
  it.each([
    ['PDF', Buffer.from('%PDF-1.7\n...'), 'application/pdf'],
    ['JPG', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), 'image/jpeg'],
    ['PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]), 'image/png'],
  ])('detecta %s por su contenido', (_n, contenido, mime) => {
    expect(detectarMime(contenido)).toBe(mime);
  });

  it('rechaza otros formatos aunque se llamen .pdf', () => {
    expect(detectarMime(Buffer.from('PK\x03\x04 zip disfrazado'))).toBeNull();
    expect(detectarMime(Buffer.alloc(0))).toBeNull();
  });

  it('limpia el nombre del archivo', () => {
    expect(nombreSeguro('../../etc/passwd')).toBe('passwd');
    expect(nombreSeguro('C:\\Users\\ana\\presupuesto "final".pdf')).toBe('presupuesto final.pdf');
    expect(nombreSeguro('\u0000\u0007')).toBe('soporte');
    expect(nombreSeguro('a'.repeat(300) + '.pdf')).toHaveLength(150);
  });
});

describe('CU-01 almacenes de soportes', () => {
  it('memoria: guarda, lee y elimina', async () => {
    const a = new AlmacenMemoria();
    await a.guardar('x/y', Buffer.from('hola'));
    expect((await a.leer('x/y')).toString()).toBe('hola');
    await a.eliminar('x/y');
    await expect(a.leer('x/y')).rejects.toThrow();
  });

  it('disco: guarda, lee, elimina y no sale de su carpeta', async () => {
    const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), 'alfa-soportes-'));
    const a = new AlmacenDisco(carpeta);
    await a.guardar('empresa/solicitud/soporte', Buffer.from('cifrado'));
    expect((await a.leer('empresa/solicitud/soporte')).toString()).toBe('cifrado');
    await a.eliminar('empresa/solicitud/soporte');
    await expect(a.leer('empresa/solicitud/soporte')).rejects.toThrow();
    await expect(a.guardar('../fuera', Buffer.from('x'))).rejects.toThrow(/inválida/);
    await fs.rm(carpeta, { recursive: true, force: true });
  });
});
