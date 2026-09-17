# CONSTITUCIÓN DEL SISTEMA: CORE RESERVAS (SAAS MARCA BLANCA)

## 1. VISIÓN GENERAL Y STACK TECNOLÓGICO
- **Proyecto:** Plataforma SaaS multi-inquilino para gestión de reservas vía WhatsApp y Dashboard de administración.
- **Frontend:** Next.js (App Router), React, Tailwind CSS.
- **Backend & Bot:** Node.js, Express, WhatsApp Web API (o similar).
- **Base de Datos:** PostgreSQL, Prisma ORM.
- **Lenguaje Global:** TypeScript estricto.

## 2. REGLAS DE DOMINIO Y ARQUITECTURA MULTI-INQUILINO
- **Agnosticismo de Negocio:** ESTRICTAMENTE PROHIBIDO el uso de terminología de nicho (ej. `paciente`, `corte`, `doctor`, `mesa`). 
- **Entidades Obligatorias:** Utiliza siempre: `Tenant` (Negocio), `User` (Cliente final), `Resource` (Personal/Sala), `Service` (Servicio ofrecido), `Booking` (Reserva).
- **Personalización Visual:** Los colores, logos y copys deben inyectarse mediante variables de entorno o archivos JSON de configuración del `Tenant`. Cero estilos "hardcodeados".

## 3. REGLAS DE COMPORTAMIENTO DEL BOT (WHATSAPP)
- **Prevención de Baneos (Anti-Spam):** Implementa siempre mecanismos de Rate Limiting y delays simulados (retrasos asíncronos) entre la lectura y el envío de mensajes. Asegura que el bot nunca entre en bucles infinitos de respuesta.
- **Gestión de Multimedia:** El bot debe procesar exclusivamente texto. Si detecta audios, imágenes, documentos o stickers, debe rechazar el formato educadamente y pedirle al usuario que escriba su respuesta.
- **Fallback a Humano (Safe Exit):** Si el bot falla en comprender la intención del usuario más de 2 veces en el mismo flujo, debe pausar la automatización de inmediato para ese chat y emitir un evento/alerta de "Requiere atención humana" hacia el Dashboard.

## 4. GOBERNANZA, SEGURIDAD Y VERIFICACIÓN (BLINDADA)
- **Detención Inmediata (Approval Gates):** Detén la ejecución y solicita mi aprobación explícita ("Aprobado") ANTES de realizar cualquiera de estas acciones:
  1. Ejecutar migraciones, alteraciones de esquema o borrado de datos en PostgreSQL.
  2. Instalar, actualizar o eliminar dependencias en `package.json`.
  3. Modificar lógica de autenticación, encriptación o middlewares de seguridad.
  4. Exponer nuevos endpoints públicos.
- **Gestión de Secretos:** Nunca imprimas en consola, ni guardes en logs, tokens de sesión de WhatsApp, JWTs o credenciales de base de datos.
- **Privacidad de Datos (PII):** Queda estrictamente prohibido imprimir en logs o registrar en texto plano los números de teléfono completos o nombres reales de los usuarios finales. Enmascara siempre estos datos (ej. `+34600***123`).
- **Formato de Solicitud de Permiso:** Cuando requieras mi aprobación, muestra: [Acción propuesta] + [Archivos afectados] + [Riesgo potencial].

## 5. ESTÁNDARES Y ESTILO DE CÓDIGO
- **Principios Estructurales:** Aplica Clean Architecture. Separa la lógica de los controladores de red (Express/Next) de la lógica de negocio (Servicios) y del acceso a datos (Repositorios).
- **TypeScript Estricto:** Prohibido el uso de `any`. Define interfaces/tipos exhaustivos en una carpeta central `/types`.
- **Manejo de Errores:** No uses `console.log` genéricos para errores en producción. Utiliza un manejador de errores global y devuelve respuestas HTTP estandarizadas.
- **Componentes React:** Usa componentes funcionales, Server Components donde sea posible (para SEO y rendimiento inicial) y hooks personalizados para la lógica compleja.

## 6. FLUJO DE TRABAJO Y DOCUMENTACIÓN AUTOMÁTICA
- **Criterio de Finalización:** Ninguna tarea técnica se da por completada hasta que el código pase el linter, esté tipado y maneje las excepciones.
- **Documentación en Código (JSDoc):** Documenta las funciones complejas, servicios de negocio y contratos de API explicando los parámetros de entrada y salida esperados.
- **Actualización Continua del Contexto:** Al finalizar un módulo clave (ej. Integración de WhatsApp), crea o actualiza el archivo `/docs/architecture.md` y el `CLAUDE.md` local de su respectiva subcarpeta con la explicación de cómo funciona dicho módulo.

## 7. COMANDOS DEL SISTEMA
- **Frontend:** `npm run dev:client`
- **Backend:** `npm run dev:server`
- **Base de Datos:** `npx prisma studio`
- **Migraciones:** `npx prisma migrate dev` (Solo bajo aprobación)

