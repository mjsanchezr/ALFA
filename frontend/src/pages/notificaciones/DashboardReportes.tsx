import React, { useEffect, useState } from 'react';

// Tipos definidos localmente en el frontend
export interface MetricaEstado {
  estado: string;
  cantidad: number;
  montoTotal: number;
}

export interface MetricaTipo {
  tipo: string;
  cantidad: number;
  montoTotal: number;
}

export interface RespuestaDashboard {
  porEstado: MetricaEstado[];
  porTipo: MetricaTipo[];
}

interface DashboardReportesProps {
  empresaId?: string;
}

export const DashboardReportes: React.FC<DashboardReportesProps> = ({ empresaId = 'EMP-01' }) => {
  const [data, setData] = useState<RespuestaDashboard | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/reportes/dashboard?empresaId=${empresaId}`)
      .then((res) => {
        if (!res.ok) throw new Error('Error al cargar datos');
        return res.json();
      })
      .then((d: RespuestaDashboard) => {
        setData(d);
        setCargando(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setCargando(false);
      });
  }, [empresaId]);

  if (cargando) return <div>Cargando dashboard...</div>;
  if (error) return <div>Error: {error}</div>;

  const totalSolicitudes =
    data?.porEstado.reduce((acc: number, curr: MetricaEstado) => acc + curr.cantidad, 0) || 0;
  const totalMonto =
    data?.porEstado.reduce((acc: number, curr: MetricaEstado) => acc + curr.montoTotal, 0) || 0;

  return (
    <div style={{ padding: '20px' }}>
      <h1>Dashboard de Solicitudes</h1>
      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
        <div style={{ padding: '15px', border: '1px solid #ccc', borderRadius: '8px' }}>
          <h3>Total Solicitudes</h3>
          <p>{totalSolicitudes}</p>
        </div>
        <div style={{ padding: '15px', border: '1px solid #ccc', borderRadius: '8px' }}>
          <h3>Monto Acumulado</h3>
          <p>${totalMonto.toLocaleString()}</p>
        </div>
      </div>

      <h2>Desglose por Estado</h2>
      <table>
        <thead>
          <tr>
            <th>Estado</th>
            <th>Cantidad</th>
            <th>Monto Total</th>
          </tr>
        </thead>
        <tbody>
          {data?.porEstado.map((item: MetricaEstado) => (
            <tr key={item.estado}>
              <td>{item.estado}</td>
              <td>{item.cantidad}</td>
              <td>${item.montoTotal.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Desglose por Tipo</h2>
      <table>
        <thead>
          <tr>
            <th>Tipo</th>
            <th>Cantidad</th>
            <th>Monto Total</th>
          </tr>
        </thead>
        <tbody>
          {data?.porTipo.map((item: MetricaTipo) => (
            <tr key={item.tipo}>
              <td>{item.tipo}</td>
              <td>{item.cantidad}</td>
              <td>${item.montoTotal.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default DashboardReportes;
