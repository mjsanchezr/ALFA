import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Empleado } from '@alfa/shared';
import { ErrorDeApi } from '../../api/cliente';
import {
  desactivarEmpleado,
  listarEmpleados,
  modificarEmpleado,
  registrarEmpleado,
} from '../../api/empleados';

const mensajeDe = (err: unknown) =>
  err instanceof ErrorDeApi ? err.message : 'No se pudo conectar con ALFA';

const FORM_VACIO = {
  cedula: '',
  nombre: '',
  area: '',
  cargo: '',
  salarioIntegral: '',
  fechaIngreso: '',
};

/** Gestión de empleados de la empresa (RF-EML-01 a RF-EML-04). Pantalla del Administrador de RRHH. */
export function GestionEmpleados() {
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Filtros aplicados (se recargan al enviar el formulario de búsqueda o al cambiar el interruptor).
  const [consulta, setConsulta] = useState<{
    buscar: string;
    area: string;
    incluirInactivos: boolean;
  }>({ buscar: '', area: '', incluirInactivos: false });
  const [buscar, setBuscar] = useState('');
  const [area, setArea] = useState('');

  // Formulario de alta/edición. `edicion` es el id del empleado en edición, o null para alta.
  const [edicion, setEdicion] = useState<string | null>(null);
  const [form, setForm] = useState(FORM_VACIO);
  const campo = (k: keyof typeof FORM_VACIO) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const cargar = useCallback(() => {
    listarEmpleados({
      buscar: consulta.buscar || undefined,
      area: consulta.area || undefined,
      activo: consulta.incluirInactivos ? undefined : true,
    })
      .then((p) => setEmpleados(p.datos))
      .catch((err: unknown) => setError(mensajeDe(err)));
  }, [consulta]);

  useEffect(cargar, [cargar]);

  function aplicarFiltros(e: FormEvent) {
    e.preventDefault();
    setConsulta((c) => ({ ...c, buscar, area }));
  }

  function editar(empleado: Empleado) {
    setEdicion(empleado.id);
    setForm({
      cedula: empleado.cedula,
      nombre: empleado.nombre,
      area: empleado.area,
      cargo: empleado.cargo,
      salarioIntegral: empleado.salarioIntegral,
      fechaIngreso: empleado.fechaIngreso,
    });
    setAviso(null);
    setError(null);
  }

  function cancelarEdicion() {
    setEdicion(null);
    setForm(FORM_VACIO);
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    try {
      if (edicion) {
        await modificarEmpleado(edicion, {
          nombre: form.nombre,
          area: form.area,
          cargo: form.cargo,
          salarioIntegral: form.salarioIntegral,
          fechaIngreso: form.fechaIngreso,
        });
        setAviso('Empleado actualizado.');
      } else {
        await registrarEmpleado(form);
        setAviso(`Empleado ${form.nombre} registrado.`);
      }
      cancelarEdicion();
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  async function desactivar(empleado: Empleado) {
    setError(null);
    setAviso(null);
    try {
      await desactivarEmpleado(empleado.id);
      cargar();
    } catch (err) {
      setError(mensajeDe(err));
    }
  }

  return (
    <section className="modulo-empleados" aria-labelledby="titulo-empleados">
      <h2 id="titulo-empleados">Empleados de la empresa</h2>
      {error && (
        <p className="mensaje-error" role="alert">
          {error}
        </p>
      )}
      {aviso && (
        <p className="mensaje-ok" role="status">
          {aviso}
        </p>
      )}

      <form className="filtros" onSubmit={aplicarFiltros}>
        <label>
          Buscar
          <input
            value={buscar}
            onChange={(e) => setBuscar(e.target.value)}
            placeholder="Cédula o nombre"
          />
        </label>
        <label>
          Filtrar por área
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Todas" />
        </label>
        <label className="filtro-interruptor">
          <input
            type="checkbox"
            checked={consulta.incluirInactivos}
            onChange={(e) => setConsulta((c) => ({ ...c, incluirInactivos: e.target.checked }))}
          />
          Incluir inactivos
        </label>
        <button className="boton boton-secundario" type="submit">
          Buscar
        </button>
      </form>

      <div className="tabla-contenedor">
        <table className="tabla">
          <thead>
            <tr>
              <th>Cédula</th>
              <th>Nombre</th>
              <th>Área</th>
              <th>Cargo</th>
              <th>Salario integral</th>
              <th>Estado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {empleados.length === 0 ? (
              <tr>
                <td colSpan={7}>No hay empleados que mostrar.</td>
              </tr>
            ) : (
              empleados.map((empleado) => (
                <tr key={empleado.id}>
                  <td>{empleado.cedula}</td>
                  <td>{empleado.nombre}</td>
                  <td>{empleado.area}</td>
                  <td>{empleado.cargo}</td>
                  <td>{empleado.salarioIntegral}</td>
                  <td>{empleado.activo ? 'Activo' : 'Inactivo'}</td>
                  <td className="acciones">
                    <button
                      type="button"
                      className="boton boton-secundario"
                      onClick={() => editar(empleado)}
                    >
                      Editar
                    </button>
                    {empleado.activo && (
                      <button
                        type="button"
                        className="boton boton-secundario"
                        onClick={() => desactivar(empleado)}
                      >
                        Desactivar
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h3 className="bloque">{edicion ? 'Editar empleado' : 'Registrar empleado'}</h3>
      <form className="formulario" onSubmit={guardar}>
        <label>
          Cédula
          <input
            required
            value={form.cedula}
            onChange={campo('cedula')}
            disabled={edicion !== null}
            placeholder="V-20111222"
            pattern="[VvEe]-\d{6,9}"
            title="V o E seguidas de 6 a 9 dígitos, p. ej. V-20111222"
          />
        </label>
        <label>
          Nombre
          <input required value={form.nombre} onChange={campo('nombre')} maxLength={200} />
        </label>
        <label>
          Área
          <input required value={form.area} onChange={campo('area')} maxLength={100} />
        </label>
        <label>
          Cargo
          <input required value={form.cargo} onChange={campo('cargo')} maxLength={100} />
        </label>
        <label>
          Salario integral
          <input
            required
            inputMode="decimal"
            placeholder="400.00"
            pattern="\d+\.\d{2}"
            title="Monto con dos decimales, p. ej. 400.00"
            value={form.salarioIntegral}
            onChange={campo('salarioIntegral')}
          />
        </label>
        <label>
          Fecha de ingreso
          <input required type="date" value={form.fechaIngreso} onChange={campo('fechaIngreso')} />
        </label>
        <div className="acciones">
          <button className="boton" type="submit">
            {edicion ? 'Guardar cambios' : 'Registrar empleado'}
          </button>
          {edicion && (
            <button type="button" className="boton boton-secundario" onClick={cancelarEdicion}>
              Cancelar
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
