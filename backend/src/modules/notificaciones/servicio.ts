import type { Pool } from 'pg';
import type { PgBoss } from 'pg-boss';
import type { BusDeEventos } from '../../shared/eventos/bus';
import type { Dependencias } from '../../dependencias';
import { COLA_CORREOS } from './contrato';
import type { ServicioNotificaciones, TrabajoCorreo } from './contrato';
import type { EventoSolicitud, Rol } from '@alfa/shared';

// Interfaz de usuario para tipar correctamente nuestro arreglo sin usar 'any'
interface UsuarioDestinatario {
  id: string;
  email: string;
}

export class ServicioNotificacionesPg implements ServicioNotificaciones {
  constructor(
    private readonly db: Pool,
    private readonly deps: Dependencias,
    private readonly boss: PgBoss,
  ) {}

  registrarSuscriptores(bus: BusDeEventos): void {
    const eventosARegistrar: Array<EventoSolicitud['evento']> = [
      'solicitud_en_revision',
      'solicitud_aprobada',
      'solicitud_rechazada',
      'solicitud_cancelada',
      'pago_confirmado',
    ];

    for (const nombreEvento of eventosARegistrar) {
      // Usamos el tipo oficial 'EventoSolicitud' que exige el ManejadorDeEvento
      bus.suscribir(nombreEvento, async (eventoOriginal: EventoSolicitud) => {
        try {
          // Aserción de tipo segura para acceder a las propiedades necesarias
          const evento = eventoOriginal as unknown as {
            empresa_id: string;
            solicitud_id?: string;
            id?: string;
            empleado_id: string;
          };

          const empresa_id = evento.empresa_id;
          const solicitud_id = evento.solicitud_id || evento.id;
          const empleado_id = evento.empleado_id;

          const reglas = await this.deps.empresas.listarReglas(empresa_id, nombreEvento);

          for (const regla of reglas) {
            let usuarios: UsuarioDestinatario[] = [];

            // 1. Validamos si el destinatario es un rol contextual o un grupo general
            if (regla.rolDestinatario === 'EMPLEADO_SOLICITANTE') {
              const usuarioSolicitante = await this.deps.empresas.obtenerUsuarioDeEmpleado(
                empresa_id,
                empleado_id,
              );
              if (usuarioSolicitante) {
                usuarios = [usuarioSolicitante as UsuarioDestinatario];
              }
            } else {
              // Si es ADMIN_RRHH, FINANZAS, etc., listamos al grupo.
              usuarios = (await this.deps.empresas.listarUsuariosPorRol(
                empresa_id,
                regla.rolDestinatario as Rol,
              )) as UsuarioDestinatario[];
            }

            // 2. Procesamos las notificaciones y encolamos los correos
            for (const usuario of usuarios) {
              const result = await this.db.query(
                `INSERT INTO notificacion (usuario_id, evento, mensaje, estado_envio, leida) 
                 VALUES ($1, $2, $3, 'PENDIENTE', false) RETURNING id`,
                [usuario.id, nombreEvento, `Actualización de solicitud: ${solicitud_id}`],
              );

              const notificacionIdGenerado = result.rows[0].id;

              const trabajo: TrabajoCorreo = {
                notificacionId: notificacionIdGenerado,
                para: usuario.email,
                asunto: 'Actualización de Solicitud ALFA',
                cuerpo: `La solicitud ${solicitud_id} ha cambiado al estado: ${nombreEvento}.`,
                evento: nombreEvento,
              };

              await this.boss.send(COLA_CORREOS, trabajo);
            }
          }
        } catch (error: unknown) {
          const mensaje = error instanceof Error ? error.message : 'Error desconocido';
          console.error(`[Notificaciones] Error procesando evento ${nombreEvento}:`, mensaje);
        }
      });
    }
  }
}
