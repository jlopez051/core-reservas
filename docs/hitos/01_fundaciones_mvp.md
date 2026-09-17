Documento de Cierre: Hito 1 - Fundaciones del MVP
Proyecto: Core Reservas (SaaS Multi-Tenant)
Fase: Hito 1 (Scaffolding y Esquema de Base de Datos)
Estado: Completado y Aprobado
1. Resumen del Hito
El objetivo principal de este hito fue establecer la arquitectura base del proyecto y el esquema de datos inicial sin comprometer la seguridad ni ejecutar conexiones a bases de datos reales. Se ha implementado con éxito una estructura de Monorepo que permite compartir código entre el frontend y el backend de forma segura y tipada.
2. Estructura y Entregables Creados
Se ha generado la siguiente estructura de directorios y tecnologías:
⚬    apps/web (Frontend): Inicializado con Next.js 16 (App Router), TypeScript y Tailwind CSS. Preparado para la construcción del Dashboard de clientes.
⚬    apps/api (Backend): Inicializado con Node.js y Express utilizando principios de Clean Architecture (controladores, servicios, repositorios, rutas). Incluye un manejador de errores global para evitar filtraciones de datos en producción y un endpoint de estado (GET /health).
⚬    packages/types: Módulo de tipos compartidos de TypeScript (ej. ApiResponse, BookingStatus, TenantBranding). Garantiza que el backend y el frontend hablen el mismo idioma sin duplicar código.
⚬    prisma/schema.prisma: Definición del esquema universal de base de datos.
⚬    docs/architecture.md: Documentación interna inicial sobre la disposición del monorepo.
3. Esquema de Base de Datos Definido
Se han estructurado las entidades obligatorias (agnósticas del modelo de negocio de cada inquilino) para el soporte Multi-Tenant:
⚬    Tenant: Datos del inquilino/negocio, incluyendo configuración de marca blanca (colores, logo).
⚬    User: Usuarios del sistema asociados a cada Tenant.
⚬    Resource: Recursos reservables (salas, profesionales, etc.).
⚬    Service: Catálogo de servicios ofrecidos.
⚬    Booking: Registro transaccional de las reservas.
4. Decisiones Técnicas y Arquitectónicas
Durante el desarrollo de este hito se tomaron las siguientes decisiones clave aprobadas por dirección:
⚬    Fijación de versión de Prisma (6.19.3): Se evitó la actualización a Prisma 7 debido a cambios de arquitectura (eliminación de datasource.url y requisito de prisma.config.ts) que habrían excedido el alcance y la complejidad del Hito 1.
⚬    Fijación de versión de TypeScript (5.9.3): Se bloqueó el uso de la versión 7.x para mantener la compatibilidad con las dependencias estructurales de typescript-eslint, garantizando que la regla strict: true funcione correctamente en todo el monorepo.
⚬    Gestión de vulnerabilidades transitivas: Se detectaron 3 hallazgos tipo "high" en deepmerge-ts (dependencia transitiva del CLI de Prisma). Se decidió no aplicar el downgrade a Prisma 6.12.0, ya que esta vulnerabilidad solo afecta al entorno de desarrollo local y no supone un riesgo para el código de producción.
⚬    Personalización de Copys del Tenant (Postergado): La inyección de textos personalizados por inquilino se excluyó del esquema de base de datos actual para evitar bloqueos; se abordará en el Hito 2 mediante un archivo de configuración (configJson).
5. Gobernanza y Seguridad (Cumplimiento de CLAUDE.md)
⚬    Se ha verificado la exclusión estricta de archivos sensibles (.env) en el control de versiones (.gitignore).
⚬    No se han ejecutado comandos de migración contra bases de datos reales (migrate dev); solo procesos de validación (validate / generate).
⚬    Ausencia total de lógica de negocio o sistemas de autenticación expuestos prematuramente en el backend.
