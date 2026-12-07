# ClassCare Campus — Plataforma de Gestión de Mantenimiento de Aulas (UTP)

Plataforma web **Full-Stack** desarrollada con **Spring Boot 4 (Java 25)**, **Angular 22** y **PostgreSQL 17** para centralizar, gestionar y monitorear en tiempo real el ciclo completo de mantenimiento de aulas y laboratorios universitarios: desde el reporte ciudadano con evidencia fotográfica hasta la atención técnica, liberación del ambiente y notificaciones en vivo.

El sistema cuenta con autenticación persistente basada en **JWT + BCrypt (RBAC)**, diseño **Material Design 3** con soporte **Modo Día / Modo Nocturno**, interfaz optimizada para **dispositivos móviles**, empaquetado completo en **contenedores Docker** (*Multi-Stage Builds*) y **despliegue en producción en la nube (Render)**.

---

## Despliegue en Vivo (Producción en Render)

| Servicio | URL Pública | Tecnología |
| :--- | :--- | :--- |
| **Aplicación Web (Frontend)** | [https://classcareutp.onrender.com](https://classcareutp.onrender.com) | Angular 22 + Nginx 1.27 Alpine (Docker) |
| **API REST (Backend)** | [https://classcare-backend.onrender.com](https://classcare-backend.onrender.com) | Spring Boot 4.1.1 + JRE 25 (Docker) |
| **Base de Datos** | `classcare-postgres` (Red interna Render) | PostgreSQL 17 |

> **Nota sobre capa gratuita de Render:** Los servicios gratuitos entran en reposo tras 15 minutos sin tráfico y tardan aproximadamente 45 segundos en reactivarse en la primera solicitud.

---

## Arquitectura General

```text
Navegador (Desktop / Móvil)
        │  HTTPS (https://classcareutp.onrender.com)
        ▼
┌──────────────────────────────────────────────────────────┐
│  Contenedor Frontend: ClassCareUTP (Nginx + Angular 22)  │
│  - Sirve la SPA compilada (try_files -> index.html)      │
│  - Proxy inverso /api/ y stream SSE hacia el Backend     │
└──────────────────────────┬───────────────────────────────┘
                           │  HTTP / HTTPS (BACKEND_URL)
                           ▼
┌──────────────────────────────────────────────────────────┐
│  Contenedor Backend: classcare-backend (Spring Boot 4)   │
│  - Seguridad Stateless JWT + BCrypt + CORS + RBAC        │
│  - Reportes, Aulas, Atenciones, Notificaciones (SSE)     │
└──────────────────────────┬───────────────────────────────┘
                           │  JDBC (DB_URL)
                           ▼
┌──────────────────────────────────────────────────────────┐
│  Base de Datos: classcare-postgres (PostgreSQL 17)       │
│  - Persistencia JPA con integridad referencial           │
└──────────────────────────────────────────────────────────┘
```

---

## Estructura del Monorepo

```text
ClassCareUTP/
├── docker-compose.yml            # Orquestación local de PostgreSQL, Backend y Frontend
├── backend/
│   ├── Dockerfile                # Multi-Stage Build (eclipse-temurin:25-jdk -> 25-jre)
│   ├── .dockerignore
│   ├── src/main/java/com/utp/herDesarrollo/
│   │   ├── aulas/                # Catálogo de aulas, validaciones y sincronización de estado
│   │   ├── reportes/             # Gestión de incidencias, evidencia fotográfica y manejo global de errores
│   │   ├── atenciones/           # Órdenes de trabajo, flujo de estados y sincronización transversal
│   │   ├── notificaciones/       # Suscripciones por aula y notificaciones en tiempo real (SSE)
│   │   ├── security/             # JWT, BCrypt, RBAC, CORS y gestión persistente de usuarios
│   │   └── config/               # Configuración CORS y sembrado inicial de datos
│   ├── src/main/resources/       # application.properties parametrizado por variables de entorno
│   └── src/test/                 # Pruebas unitarias, integración JPA/Security/CORS y E2E
└── frontend/
    ├── Dockerfile                # Multi-Stage Build (node:22-alpine -> nginx:1.27-alpine)
    ├── nginx.conf                # Plantilla Nginx SPA + proxy /api/ + SSE sin buffering
    ├── .dockerignore
    ├── public/                   # Favicon institucional (favicon.svg, favicon.ico, apple-touch-icon.png)
    └── src/app/
        ├── aula/                 # Catálogo de aulas y Seguimiento de Aulas (/aulas/seguimiento)
        ├── components/           # Login, Reportes (lista, formulario, detalle), Atenciones y Notificaciones
        ├── interceptors/         # Interceptor HTTP funcional para Bearer JWT
        ├── models/               # Modelos y DTOs TypeScript
        └── services/             # Servicios reactivos con Signals y HttpClient
```

---

## Módulos Integrados del Sistema

### 1. Portal de Acceso y Gestión de Usuarios (`/login`)
* **Inicio orientado al usuario:** La aplicación abre en `/login` en modo **Invitado** (sin sesiones privilegiadas automáticas), con botón explícito **Continuar como invitado** para consulta rápida o inicio de sesión con cuenta institucional.
* **Autenticación persistente:** Usuarios almacenados en PostgreSQL con contraseñas cifradas mediante **BCrypt** y tokens **JWT** firmados con `jjwt`.
* **Gobernanza de roles:** El registro público crea cuentas de rol `ALUMNO`; el alta de personal (`TECNICO` / `ADMIN`), el directorio de cuentas y el control de disponibilidad de turno están restringidos al rol `ADMIN`.

### 2. Módulo de Reportes (`/reportes`)
* **Ciclo CRUD completo y trazabilidad:** Listado con búsqueda en vivo, filtros unificados (*categoría, prioridad, ordenamiento, Mis Reportes y manejo de resueltos*), vista de detalle (`/reportes/:id`), creación (`/reportes/nuevo`), edición (`/reportes/:id/editar`) y eliminación exclusiva para `ADMIN`.
* **Evidencia fotográfica opcional:** Carga de imágenes con compresión automática en cliente (`<canvas>` a JPEG ligero), vista previa en vivo, visor **Lightbox** en el detalle e inclusión en el **Acta de Incidencia imprimible (PDF)**.
* **Tablero escalable y control por rol:** Separación entre **Incidencias Activas** e **Historial de Resueltos** con paginación; la **Franja Analítica**, la **Vista de Tabla Ejecutiva** y la **exportación a CSV (UTF-8)** se muestran únicamente a `TECNICO` y `ADMIN`.
* **Indicadores SLA y seguimiento:** Sellos de antigüedad de atención, notas rápidas de inspección y prevención automática de reportes duplicados activos en la misma aula y categoría.
* **Validación sincronizada con Aulas:** El formulario acepta automáticamente cualquier código de ambiente registrado en el catálogo de Aulas (`GET /api/aulas`) hasta 30 caracteres.

### 3. Módulo de Aulas (`/aulas` y `/aulas/seguimiento`)
* **Catálogo de infraestructura:** Gestión de aulas y laboratorios con código único, ubicación, aforo, filtros, paginación y placas arquitectónicas en relieve.
* **Seguimiento de Aulas (`/aulas/seguimiento`):** Vista consolidada que cruza el estado operativo de cada aula con sus incidencias y atenciones técnicas asociadas.
* **Sincronización automática e integridad referencial:** Relación `@ManyToOne` entre `Reporte` y `Aula`; un reporte de prioridad `ALTA` o en atención cambia el aula a `Mantenimiento`, y al resolverse todas las incidencias activas vuelve automáticamente a `Disponible`.

### 4. Módulo de Atenciones (`/atenciones`)
* **Bandeja de triaje y órdenes de trabajo:** Gestión de asignaciones técnicas con flujo progresivo (`PENDIENTE` -> `EN_ATENCION` -> `RESUELTO`), rastreador **SLA en tiempo real**, filtros por urgencia/SLA, evidencia fotográfica de resolución y exportación **CSV**.
* **Ficha Técnica / Acta de Conformidad:** Modal imprimible con el dictamen técnico y trazabilidad de cierre.
* **Reglas de consistencia:** Impide generar órdenes sobre reportes ya resueltos y sincroniza automáticamente el estado hacia **Reportes** y **Aulas**.

### 5. Centro de Notificaciones en Tiempo Real (`/api/notificaciones`)
* **Suscripción por aula:** Los usuarios autenticados pueden seguir aulas específicas y recibir alertas persistentes al registrarse un nuevo reporte, iniciar su atención o resolverse la incidencia.
* **Entrega en vivo (SSE):** Conexión autenticada **Server-Sent Events** (`/api/notificaciones/stream`) configurada en Nginx sin *buffering* para entrega instantánea, con respaldo periódico automático.

---

## Seguridad, Roles (RBAC) y Credenciales

| Rol / Acceso | Permisos Principales |
| :--- | :--- |
| **Invitado** *(sin sesión)* | Consultar aulas, seguimiento, reportes y atenciones; registrar nuevos reportes (`POST /api/reportes`). |
| `ROLE_ALUMNO` | Todo lo de Invitado + seguir aulas, recibir notificaciones en tiempo real y filtrar *Mis Reportes*. |
| `ROLE_TECNICO` | Todo lo de Alumno + franja analítica, tabla ejecutiva, CSV, gestionar aulas, editar reportes y atender/cerrar órdenes (`POST/PUT /api/atenciones`). |
| `ROLE_ADMIN` | Control total del sistema + eliminar reportes (`DELETE /api/reportes/**`) + gestión de cuentas y personal técnico. |

### Credenciales de Demostración (sembradas automáticamente en BD)

| Usuario | Contraseña | Rol |
| :--- | :--- | :--- |
| `admin` | `admin123` | `ROLE_ADMIN` |
| `tecnico` | `tecnico123` | `ROLE_TECNICO` |
| `alumno` | `alumno123` | `ROLE_ALUMNO` |

---

## Ejecución con Docker (Recomendado)

### Prerrequisito
* **Docker Desktop** instalado y en ejecución (**Engine running**).

### Levantar el sistema completo en un solo comando
```powershell
git clone https://github.com/Alen-joestar/ClassCareUTP.git
cd ClassCareUTP
docker compose up -d --build
```

### Verificar estado y acceder
```powershell
docker compose ps
```
* **Portal Web (Nginx + Angular):** [http://localhost:4200](http://localhost:4200)
* **API Backend (Spring Boot):** [http://localhost:8080/api/reportes](http://localhost:8080/api/reportes)
* **PostgreSQL (puerto externo local):** `localhost:5433` *(base de datos `classcare_db`, volumen persistente `postgres_data`)*

### Detener los contenedores (conservando datos)
```powershell
docker compose down
```

---

## Variables de Entorno (Local y Despliegue en Nube)

| Servicio | Variable | Valor por Defecto (Local) | Uso en Producción (Render) |
| :--- | :--- | :--- | :--- |
| **Backend** | `DB_URL` | `jdbc:postgresql://localhost:5432/classcare_db` | `jdbc:postgresql://<HOST>:5432/classcare_db` |
| **Backend** | `DB_USERNAME` / `DB_PASSWORD` | `postgres` / `postgres` | Credenciales generadas por PostgreSQL en Render |
| **Backend** | `APP_CORS_ALLOWED_ORIGINS` | `http://localhost:4200,http://localhost:80,http://localhost` | `https://classcareutp.onrender.com` |
| **Backend** | `PORT` | `8080` | Inyectado automáticamente por Render |
| **Backend** | `JAVA_TOOL_OPTIONS` | *(opcional)* | `-Xmx320m` (optimización para 512 MB RAM) |
| **Frontend** | `BACKEND_URL` | `http://backend:8080` | `https://classcare-backend.onrender.com` |
| **Frontend** | `PORT` | `80` | Inyectado automáticamente por Render |

---

## Ejecución Manual para Desarrollo (sin Docker)

### Prerrequisitos
* **JDK 25**, **Node.js 22+**, **npm** y **PostgreSQL** activo en `localhost:5432` con la base de datos `classcare_db`.

### Backend (Spring Boot)
```powershell
cd backend
.\gradlew.bat test
.\gradlew.bat bootRun
```

### Frontend (Angular)
```powershell
cd frontend
npm.cmd install
npm.cmd run build
npm.cmd start
```

---

## Tecnologías Principales

* **Backend:** Java 25, Spring Boot 4.1.1, Spring Web MVC, Spring Data JPA, Spring Security 7, JJWT `0.12.6`, PostgreSQL 17, H2 (pruebas), JUnit 5, Mockito, MockMvc, Gradle Wrapper.
* **Frontend:** Angular 22 (Standalone Components, Signals, Reactive Forms, HttpClient), Angular Material 3, SCSS responsive móvil, Vitest.
* **Infraestructura y Despliegue:** Docker (*Multi-Stage Builds*), Docker Compose, Nginx 1.27 Alpine (SPA + Proxy Inverso + SSE), Render Cloud.
