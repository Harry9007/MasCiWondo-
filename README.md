# 🥋 MasCiWondo
## Planificador de Ciclos de Taekwondo (Web + Móvil)

**MasCiWondo** es una plataforma web y móvil orientada a la planificación deportiva y el control de carga en **Taekwondo** (*Kyorugi*, *Poomsae* y acondicionamiento físico), estructurando entrenamientos en **macrociclos**, **mesociclos**, **microciclos** y **sesiones semanales**.

Está diseñada para cubrir tanto la gestión de entrenadores como la autorregulación del practicante:

- **Planes para uno mismo**: cada deportista o entrenador crea los suyos. El entrenador también los crea para los deportistas que le comparten su código.
- **Control de sobrecarga y fatiga (RPE)** con generación de **planes alternativos más ligeros**.
- **Descarga de los planes** en **PDF** y **Excel** para verlos sin internet.

---

## 📁 Estructura del Proyecto

```text
masciwondo/
├── backend/                  # API REST con Node.js, Express y MySQL / TiDB Cloud
│   ├── src/
│   │   ├── config/           # Configuración y pool de conexión (db.js)
│   │   ├── controllers/      # Lógica de autenticación, ciclos y sesiones
│   │   ├── routes/           # Definición de rutas de la API
│   │   ├── services/         # Reglas del programa
│   │   └── server.js         # Punto de entrada y configuración de Express
│   ├── scripts/              # migrar, hacer-admin, probar-correo y restablecer-clave
│   ├── .env.example          # Plantilla de variables de entorno (sin credenciales reales)
│   └── package.json
├── database/                 # Esquema SQL, migraciones y datos semilla
├── docs/                     # Documentación del plan de trabajo y reglas deportivas
├── frontend/
│   ├── web/                  # Pantallas para computador, con los estilos y el JavaScript de ambas versiones
│   │   ├── css/
│   │   └── js/
│   └── mobile/               # Las mismas pantallas para celular
├── shared/                   # Funciones compartidas en JavaScript (periodización y ajustes)
├── .gitignore
└── README.md