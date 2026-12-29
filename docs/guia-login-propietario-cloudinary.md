# Guía práctica: login local de propietario, perfil y Cloudinary

## Objetivo y decisiones de arquitectura

Esta guía describe cómo construir un login local para una sola persona propietaria, sin registro público, usando el stack que ya aparece en este repositorio:

- API: Node.js 22, Express y Mongoose.
- Base de datos: MongoDB.
- Contraseñas: bcryptjs.
- Sesión: JWT enviado en el header `x-token`.
- Frontend: React + Vite, React Router y Redux Toolkit.
- Fotos de perfil: Cloudinary, con carga desde la API (no desde el navegador).
- Cambios del esquema de MongoDB: `migrate-mongo`.
- Alta inicial del propietario: un script `seed.ts` con `tsx`.

El backend actual ya usa Express, Mongoose, JWT, bcryptjs y validación de campos. El código React está en `src/`, pero las dependencias del frontend no están declaradas en el `package.json` raíz. La propuesta de estructura al final separa `frontend/` y `backend/`; también puedes adaptar las rutas si quieres conservar la estructura actual.

**No se implementa una ruta pública de registro.** El usuario propietario se crea una sola vez mediante el seed y luego inicia sesión con email y contraseña.

## 1. Estructura objetivo

```text
calendar/
├── backend/
│   ├── controllers/
│   ├── database/
│   ├── helpers/
│   ├── middlewares/
│   ├── migrations/
│   ├── models/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── .env
│   ├── .env.example
│   ├── index.js
│   ├── migrate-mongo-config.js
│   └── package.json
└── frontend/
    ├── src/
    │   ├── app/
    │   ├── features/
    │   ├── pages/
    │   ├── components/
    │   └── main.jsx
    ├── .env
    └── package.json
```

En un repositorio ya existente no es obligatorio mover todo. Lo importante es separar las responsabilidades: el navegador presenta la interfaz; solo el backend tiene secretos y habla con MongoDB y Cloudinary.

## 2. Requisitos e instalación

Instala Node.js 22.x y npm 10 o superior. Comprueba las versiones:

```bash
node --version
npm --version
```

### Backend

Desde la carpeta del backend (en este repositorio, inicialmente la raíz):

```bash
npm install
npm install cloudinary multer express-rate-limit
npm install --save-dev migrate-mongo tsx typescript @types/node
```

Las dependencias existentes cubren Express, MongoDB/Mongoose, JWT, bcrypt, CORS, dotenv y validación. Las nuevas cubren:

- `cloudinary`: SDK oficial para almacenar y borrar imágenes.
- `multer`: recibe `multipart/form-data` y limita el tamaño del archivo.
- `express-rate-limit`: reduce intentos automatizados contra el login.
- `migrate-mongo`: ejecuta migraciones versionadas de MongoDB.
- `tsx` y `typescript`: ejecutan el seed escrito en TypeScript.
- `@types/node`: tipos de Node usados por TypeScript.

Si ejecutas estos comandos en la raíz actual, conserva las dependencias existentes. Para los comandos de esta guía, configura los scripts de `package.json`:

```json
{
  "scripts": {
    "dev": "nodemon index.js",
    "start": "node index.js",
    "db:status": "migrate-mongo status",
    "db:up": "migrate-mongo up",
    "db:down": "migrate-mongo down",
    "seed:owner": "tsx scripts/seed.ts"
  }
}
```

No reemplaces el resto del `package.json`: integra estos scripts y dependencias con lo que ya tenga el proyecto.

### Frontend

Una opción limpia es crear Vite dentro de `frontend/`:

```bash
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install axios @reduxjs/toolkit react-redux react-router-dom
```

React y Vite son instalados por el template. No se necesita una librería para manejar el formulario; se puede usar estado de React. Puedes añadir una biblioteca de componentes cuando exista una necesidad visual concreta.

## 3. Variables de entorno

En `backend/.env` (no se sube a Git):

```dotenv
PORT=4001
DB_CNN=mongodb://127.0.0.1:27017/calendar
SECRET_JWT_SEED=reemplazar-por-un-secreto-largo-aleatorio
JWT_EXPIRES_IN=2h
OWNER_NAME=Propietario
OWNER_EMAIL=owner@example.com
OWNER_PASSWORD=reemplazar-por-una-clave-larga
CLOUDINARY_CLOUD_NAME=tu_cloud
CLOUDINARY_API_KEY=tu_api_key
CLOUDINARY_API_SECRET=tu_api_secret
```

Para generar un secreto JWT en una terminal segura:

```bash
openssl rand -base64 48
```

En `frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:4001/api
```

Vite expone al navegador cualquier variable cuyo nombre comience con `VITE_`. Por eso **nunca** pongas en el frontend `DB_CNN`, `SECRET_JWT_SEED` ni las credenciales de Cloudinary. El `.env` real debe estar ignorado por Git; el `.env.example` solo debe tener valores de muestra, nunca credenciales activas.

## 4. Modelo de usuario

El modelo guarda el hash de la contraseña, nunca la contraseña original. La foto guarda URL y `public_id`: la URL sirve para mostrarla y el `public_id` permite reemplazar/borrar el recurso en Cloudinary.

`backend/models/Usuario.js`:

```js
const { Schema, model } = require('mongoose');

const UsuarioSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
    select: false,
  },
  profilePhotoUrl: {
    type: String,
    default: null,
  },
  profilePhotoPublicId: {
    type: String,
    default: null,
  },
}, { timestamps: true });

module.exports = model('Usuario', UsuarioSchema);
```

`select: false` evita incluir el hash accidentalmente en lecturas normales. El login lo solicita explícitamente. `unique: true` crea/declara un índice; no es un validador de duplicados, por lo que el seed y la API también deben tratar el error de índice duplicado.

## 5. Migraciones MongoDB

MongoDB no requiere migraciones para cada cambio opcional del documento, pero las migraciones versionadas son útiles para índices y transformaciones de datos. `migrate-mongo` guarda qué archivos se ejecutaron en una colección de control.

`backend/migrate-mongo-config.js`:

```js
require('dotenv').config();

if (!process.env.DB_CNN) {
  throw new Error('Falta configurar DB_CNN');
}

module.exports = {
  mongodb: {
    url: process.env.DB_CNN,
    databaseName: null,
    options: {},
  },
  migrationsDir: 'migrations',
  changelogCollectionName: 'changelog',
  lockCollectionName: 'changelog_lock',
  lockTtl: 0,
  migrationFileExtension: '.js',
};
```

Inicializa la carpeta y la configuración una sola vez:

```bash
npx migrate-mongo init
```

El comando crea `migrate-mongo-config.js` y la carpeta de migraciones. Edita el archivo de configuración generado para que cargue `dotenv` y use la configuración mostrada arriba; no ejecutes `init` encima de una configuración existente. Luego crea una migración:

```bash
npx migrate-mongo create add-profile-photo-fields
```

Un ejemplo de migración aditiva para documentos antiguos:

`backend/migrations/<fecha>-add-profile-photo-fields.js`:

```js
module.exports = {
  async up(db) {
    await db.collection('usuarios').updateMany(
      { profilePhotoUrl: { $exists: false } },
      { $set: { profilePhotoUrl: null } },
    );

    await db.collection('usuarios').updateMany(
      { profilePhotoPublicId: { $exists: false } },
      { $set: { profilePhotoPublicId: null } },
    );
  },

  async down(db) {
    await db.collection('usuarios').updateMany(
      { profilePhotoUrl: null },
      { $unset: { profilePhotoUrl: '' } },
    );

    await db.collection('usuarios').updateMany(
      { profilePhotoPublicId: null },
      { $unset: { profilePhotoPublicId: '' } },
    );
  },
};
```

Ejecuta y revisa el estado:

```bash
npm run db:status
npm run db:up
npm run db:status
```

Para revertir la última migración:

```bash
npm run db:down
```

Antes de una migración de producción: respalda la base, prueba `up` y `down` en una copia, y evita que varios despliegues ejecuten migraciones concurrentemente. Una migración de `down` debe revertir solamente los cambios que la migración hizo; no la uses para borrar datos legítimos.

## 6. Seed TypeScript para crear un único propietario

El seed es idempotente: si ya existe el propietario configurado, no cambia su contraseña ni crea otra cuenta. Si encuentra un usuario con otro email, falla para no convertir el modo de cuenta única en múltiples cuentas.

`backend/scripts/seed.ts`:

```ts
import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Usuario from '../models/Usuario.js';

async function main() {
  const { DB_CNN, OWNER_NAME, OWNER_EMAIL, OWNER_PASSWORD } = process.env;

  if (!DB_CNN || !OWNER_NAME || !OWNER_EMAIL || !OWNER_PASSWORD) {
    throw new Error(
      'Configura DB_CNN, OWNER_NAME, OWNER_EMAIL y OWNER_PASSWORD antes del seed',
    );
  }

  if (OWNER_PASSWORD.length < 12) {
    throw new Error('OWNER_PASSWORD debe tener al menos 12 caracteres');
  }

  await mongoose.connect(DB_CNN);

  const email = OWNER_EMAIL.trim().toLowerCase();
  const users = await Usuario.find({}).select('_id email').limit(2);

  if (users.length > 1) {
    throw new Error('Hay más de una cuenta: revisa la base antes de continuar');
  }

  if (users.length === 1) {
    if (users[0].email !== email) {
      throw new Error(
        'Ya existe otra cuenta; no se creará un segundo propietario',
      );
    }

    console.log('El propietario ya existe; no se realizaron cambios');
    return;
  }

  const password = await bcrypt.hash(OWNER_PASSWORD, 12);

  await Usuario.create({
    name: OWNER_NAME.trim(),
    email,
    password,
  });

  console.log(`Propietario creado: ${email}`);
}

main()
  .catch((error) => {
    console.error('Falló el seed del propietario:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
```

Si TypeScript señala que no encuentra tipos para el modelo JavaScript, agrega `backend/tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "moduleResolution": "Node",
    "allowJs": true,
    "checkJs": false,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "strict": true
  },
  "include": ["scripts/**/*.ts", "models/**/*.js"]
}
```

Ejecuta el seed una vez que `DB_CNN` y las variables del propietario estén configuradas:

```bash
npm run seed:owner
```

El seed no debe imprimir la contraseña ni el hash. En producción, entrega la contraseña inicial por un canal seguro y cámbiala si la política operativa lo requiere.

## 7. JWT y middleware de autenticación

`backend/helpers/jwt.js`:

```js
const jwt = require('jsonwebtoken');

const generarJWT = (uid, name) => new Promise((resolve, reject) => {
  const secret = process.env.SECRET_JWT_SEED;
  if (!secret) {
    return reject(new Error('Falta configurar SECRET_JWT_SEED'));
  }

  jwt.sign(
    { uid, name },
    secret,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h' },
    (error, token) => {
      if (error || !token) {
        return reject(error || new Error('No se pudo generar el token'));
      }
      resolve(token);
    },
  );
});

module.exports = { generarJWT };
```

`backend/middlewares/validar-jwt.js`:

```js
const jwt = require('jsonwebtoken');

const validarJWT = (req, res, next) => {
  const token = req.header('x-token');

  if (!token) {
    return res.status(401).json({ ok: false, msg: 'Autenticación requerida' });
  }

  try {
    const payload = jwt.verify(token, process.env.SECRET_JWT_SEED);
    if (typeof payload === 'string' || !payload.uid) {
      return res.status(401).json({ ok: false, msg: 'Token no válido' });
    }

    req.uid = payload.uid;
    next();
  } catch {
    return res.status(401).json({ ok: false, msg: 'Token no válido o vencido' });
  }
};

module.exports = { validarJWT };
```

El cliente no decide qué usuario consultar: los controladores de perfil usan `req.uid`, que sale de un JWT verificado. Nunca aceptes un `uid` arbitrario del body para consultar o actualizar un perfil.

## 8. Login local sin registro público

Usa una respuesta genérica ante email/contraseña incorrectos para no revelar si una dirección existe. El rate limiter reduce intentos repetidos. La creación del propietario permanece en el seed, no en un endpoint público.

`backend/controllers/auth.js`:

```js
const bcrypt = require('bcryptjs');
const Usuario = require('../models/Usuario');
const { generarJWT } = require('../helpers/jwt');

const loginUsuario = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const usuario = await Usuario.findOne({ email }).select('+password');
    const passwordValido = usuario
      ? await bcrypt.compare(password, usuario.password)
      : false;

    if (!usuario || !passwordValido) {
      return res.status(401).json({
        ok: false,
        msg: 'Email o contraseña incorrectos',
      });
    }

    const token = await generarJWT(usuario.id, usuario.name);
    return res.json({
      ok: true,
      user: {
        uid: usuario.id,
        name: usuario.name,
        email: usuario.email,
      },
      token,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = { loginUsuario };
```

`backend/routes/auth.js`:

```js
const { Router } = require('express');
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const { loginUsuario } = require('../controllers/auth');
const { validarCampos } = require('../middlewares/validar-campos');

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { ok: false, msg: 'Demasiados intentos; inténtalo más tarde' },
});

router.post(
  '/login',
  loginLimiter,
  [
    body('email').isEmail().withMessage('Email inválido'),
    body('password').isString().isLength({ min: 1, max: 200 }),
    validarCampos,
  ],
  loginUsuario,
);

module.exports = router;
```

Adapta `validarCampos` para que su middleware llame a `next()` cuando no haya errores. Monta la ruta desde `index.js`:

```js
app.use('/api/auth', require('./routes/auth'));
```

El middleware puede tener esta implementación:

`backend/middlewares/validar-campos.js`:

```js
const { validationResult } = require('express-validator');

const validarCampos = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      ok: false,
      errors: errors.mapped(),
    });
  }
  return next();
};

module.exports = { validarCampos };
```

Ejemplo mínimo de arranque, integrando las rutas anteriores:

`backend/index.js`:

```js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { dbConnection } = require('./database/config');

const required = [
  'SECRET_JWT_SEED',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Faltan variables de entorno: ${missing.join(', ')}`);
}

const app = express();
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
}));
app.use(express.json({ limit: '100kb' }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/events', require('./routes/events'));

app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, msg: 'Endpoint no encontrado' });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ ok: false, msg: 'La imagen supera 5 MB' });
  }
  if (error.status === 400) {
    return res.status(400).json({ ok: false, msg: error.message });
  }
  if (error.name === 'MulterError') {
    return res.status(400).json({ ok: false, msg: 'Archivo no válido' });
  }
  return res.status(500).json({ ok: false, msg: 'Error interno del servidor' });
});

async function startServer() {
  await dbConnection();
  const port = process.env.PORT || 4001;
  app.listen(port, () => console.log(`API lista en puerto ${port}`));
}

startServer().catch((error) => {
  console.error('No se pudo iniciar la API:', error);
  process.exitCode = 1;
});
```

El `fileFilter` asigna estado `400` al error de formato, mientras que Multer reporta el límite de tamaño con su código específico. En producción registra detalles internos en el servidor, no traces en la respuesta HTTP.

El login queda en `POST /api/auth/login` con body JSON:

```json
{
  "email": "owner@example.com",
  "password": "la-clave-del-propietario"
}
```

Una respuesta correcta:

```json
{
  "ok": true,
  "user": {
    "uid": "id-de-mongodb",
    "name": "Propietario",
    "email": "owner@example.com"
  },
  "token": "jwt-firmado"
}
```

No devuelvas el documento Mongoose entero ni el campo `password`.

## 9. Cloudinary y subida/reemplazo de foto

La API recibe una imagen, la sube a Cloudinary y guarda su `secure_url` y `public_id`. No envíes credenciales de Cloudinary al frontend. El archivo anterior se elimina solo después de que la nueva foto se haya subido y guardado correctamente.

`backend/services/cloudinary.js`:

```js
const cloudinary = require('cloudinary').v2;

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const subirFoto = (buffer) => new Promise((resolve, reject) => {
  const stream = cloudinary.uploader.upload_stream(
    {
      folder: 'calendar/profile',
      resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      transformation: [{ width: 800, height: 800, crop: 'limit' }],
    },
    (error, result) => {
      if (error) return reject(error);
      if (!result) return reject(new Error('Cloudinary no devolvió resultado'));
      resolve(result);
    },
  );

  stream.end(buffer);
});

const borrarFoto = (publicId) => cloudinary.uploader.destroy(publicId);

module.exports = { subirFoto, borrarFoto };
```

`backend/middlewares/validar-foto.js`:

```js
const multer = require('multer');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      const error = new Error('Formato permitido: JPEG, PNG o WebP');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

module.exports = { upload };
```

El filtro MIME ayuda a dar feedback, pero el MIME enviado por el cliente puede falsificarse. En aplicaciones expuestas a riesgo alto, valida la firma real del archivo (por ejemplo con una librería de detección de tipo), conserva el límite de tamaño y considera una política estricta de formatos.

`backend/controllers/profile.js`:

```js
const Usuario = require('../models/Usuario');
const { subirFoto, borrarFoto } = require('../services/cloudinary');

const obtenerPerfil = async (req, res, next) => {
  try {
    const usuario = await Usuario.findById(req.uid)
      .select('name email profilePhotoUrl createdAt updatedAt');

    if (!usuario) {
      return res.status(404).json({ ok: false, msg: 'Perfil no encontrado' });
    }

    return res.json({ ok: true, profile: usuario });
  } catch (error) {
    return next(error);
  }
};

const actualizarPerfil = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name || name.length > 100) {
      return res.status(400).json({ ok: false, msg: 'Nombre inválido' });
    }

    const usuario = await Usuario.findByIdAndUpdate(
      req.uid,
      { $set: { name } },
      { new: true, runValidators: true, select: 'name email profilePhotoUrl' },
    );

    if (!usuario) {
      return res.status(404).json({ ok: false, msg: 'Perfil no encontrado' });
    }
    return res.json({ ok: true, profile: usuario });
  } catch (error) {
    return next(error);
  }
};

const reemplazarFoto = async (req, res, next) => {
  let nuevaFoto;

  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, msg: 'Adjunta una imagen' });
    }

    const usuario = await Usuario.findById(req.uid);
    if (!usuario) {
      return res.status(404).json({ ok: false, msg: 'Perfil no encontrado' });
    }

    const fotoAnterior = usuario.profilePhotoPublicId;
    nuevaFoto = await subirFoto(req.file.buffer);

    usuario.profilePhotoUrl = nuevaFoto.secure_url;
    usuario.profilePhotoPublicId = nuevaFoto.public_id;
    await usuario.save();

    if (fotoAnterior && fotoAnterior !== nuevaFoto.public_id) {
      try {
        await borrarFoto(fotoAnterior);
      } catch (cleanupError) {
        // El perfil ya apunta a la nueva foto. Registrar para limpiar el recurso huérfano.
        console.error('No se pudo borrar la foto anterior de Cloudinary:', cleanupError);
      }
    }

    return res.json({
      ok: true,
      profile: {
        uid: usuario.id,
        name: usuario.name,
        email: usuario.email,
        profilePhotoUrl: usuario.profilePhotoUrl,
      },
    });
  } catch (error) {
    if (nuevaFoto?.public_id) {
      try {
        await borrarFoto(nuevaFoto.public_id);
      } catch (cleanupError) {
        console.error('No se pudo limpiar la nueva foto de Cloudinary:', cleanupError);
      }
    }
    return next(error);
  }
};

module.exports = { obtenerPerfil, actualizarPerfil, reemplazarFoto };
```

`backend/routes/profile.js`:

```js
const { Router } = require('express');
const { validarJWT } = require('../middlewares/validar-jwt');
const { upload } = require('../middlewares/validar-foto');
const {
  obtenerPerfil,
  actualizarPerfil,
  reemplazarFoto,
} = require('../controllers/profile');

const router = Router();

router.use(validarJWT);
router.get('/', obtenerPerfil);
router.patch('/', actualizarPerfil);
router.put('/photo', upload.single('photo'), reemplazarFoto);

module.exports = router;
```

Monta el perfil en `index.js`:

```js
app.use('/api/profile', require('./routes/profile'));
```

La carga usa `PUT /api/profile/photo` con `multipart/form-data`, campo de archivo llamado `photo`. Endpoints resultantes:

- `GET /api/profile`: devuelve el perfil autenticado.
- `PATCH /api/profile`: actualiza el nombre del propietario.
- `PUT /api/profile/photo`: carga o reemplaza la foto.

Todos requieren `x-token`. Nunca recibas `profilePhotoPublicId` del navegador; el backend conserva y reemplaza el ID de Cloudinary.

## 10. CORS, errores y arranque del servidor

Permite únicamente el origen conocido del frontend en producción. No uses `cors()` abierto si la API se expone públicamente.

```js
const cors = require('cors');

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
}));
app.use(express.json({ limit: '100kb' }));
```

Multer y Cloudinary pueden producir errores; añade un middleware final para no devolver trazas al cliente:

```js
app.use((error, _req, res, _next) => {
  console.error(error);
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ ok: false, msg: 'La imagen supera 5 MB' });
  }
  return res.status(500).json({ ok: false, msg: 'Error interno del servidor' });
});
```

En la inicialización, valida que `SECRET_JWT_SEED`, `DB_CNN` y las credenciales Cloudinary estén configuradas antes de aceptar tráfico. La conexión MongoDB debe completarse antes de `app.listen()`.

## 11. Frontend: capas y responsabilidades

Estructura sugerida:

```text
frontend/src/
├── app/
│   ├── App.jsx
│   ├── router.jsx
│   └── store.js
├── api/
│   └── calendarApi.js
├── features/
│   ├── auth/
│   │   ├── authSlice.js
│   │   ├── authThunks.js
│   │   └── LoginPage.jsx
│   └── profile/
│       ├── ProfilePage.jsx
│       └── profileApi.js
├── components/
│   ├── ProtectedRoute.jsx
│   └── AppLayout.jsx
└── main.jsx
```

- **Pages**: componen pantallas y formularios.
- **API**: configura Axios y las llamadas HTTP.
- **Features**: agrupan lógica, estado y UI de autenticación/perfil.
- **Redux**: conserva estado de sesión visible para la interfaz; no reemplaza la verificación del servidor.
- **Router**: muestra login o contenido privado según el estado de autenticación.

### Axios con header `x-token`

`frontend/src/api/calendarApi.js`:

```js
import axios from 'axios';

export const calendarApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
});

calendarApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.set('x-token', token);
  return config;
});
```

### Estado de sesión (Redux Toolkit)

`frontend/src/features/auth/authSlice.js`:

```js
import { createSlice } from '@reduxjs/toolkit';

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    status: 'checking',
    user: null,
    error: null,
  },
  reducers: {
    loginSuccess(state, action) {
      state.status = 'authenticated';
      state.user = action.payload;
      state.error = null;
    },
    logout(state, action) {
      state.status = 'not-authenticated';
      state.user = null;
      state.error = action.payload || null;
    },
    setChecking(state) {
      state.status = 'checking';
      state.error = null;
    },
  },
});

export const { loginSuccess, logout, setChecking } = authSlice.actions;
export default authSlice.reducer;
```

`frontend/src/app/store.js`:

```js
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';

export const store = configureStore({
  reducer: { auth: authReducer },
});
```

### Acciones de login y restauración

`frontend/src/features/auth/authThunks.js`:

```js
import { calendarApi } from '../../api/calendarApi';
import { loginSuccess, logout, setChecking } from './authSlice';

export const startLogin = (credentials) => async (dispatch) => {
  dispatch(setChecking());
  try {
    const { data } = await calendarApi.post('/auth/login', credentials);
    localStorage.setItem('token', data.token);
    dispatch(loginSuccess(data.user));
  } catch {
    localStorage.removeItem('token');
    dispatch(logout('No se pudo iniciar sesión. Revisa tus credenciales.'));
  }
};

export const restoreSession = () => async (dispatch) => {
  const token = localStorage.getItem('token');
  if (!token) {
    dispatch(logout());
    return;
  }

  dispatch(setChecking());
  try {
    const { data } = await calendarApi.get('/profile');
    dispatch(loginSuccess({
      uid: data.profile._id,
      name: data.profile.name,
      email: data.profile.email,
      profilePhotoUrl: data.profile.profilePhotoUrl,
    }));
  } catch {
    localStorage.removeItem('token');
    dispatch(logout());
  }
};

export const startLogout = () => (dispatch) => {
  localStorage.removeItem('token');
  dispatch(logout());
};
```

### Formulario de login

`frontend/src/features/auth/LoginPage.jsx`:

```jsx
import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { startLogin } from './authThunks';

export function LoginPage() {
  const dispatch = useDispatch();
  const { status, error } = useSelector((state) => state.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = (event) => {
    event.preventDefault();
    dispatch(startLogin({ email, password }));
  };

  return (
    <main>
      <h1>Iniciar sesión</h1>
      <form onSubmit={submit}>
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={status === 'checking'}>
          {status === 'checking' ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </main>
  );
}
```

No incluyas una pantalla de registro. La ruta de login es para la única cuenta creada por el seed.

### Rutas privadas y restauración al cargar

`frontend/src/app/router.jsx`:

```jsx
import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { LoginPage } from '../features/auth/LoginPage';
import { restoreSession } from '../features/auth/authThunks';
import { ProfilePage } from '../features/profile/ProfilePage';

export function AppRouter() {
  const dispatch = useDispatch();
  const status = useSelector((state) => state.auth.status);

  useEffect(() => {
    dispatch(restoreSession());
  }, [dispatch]);

  if (status === 'checking') return <p>Cargando sesión…</p>;

  return (
    <Routes>
      <Route
        path="/login"
        element={status === 'authenticated' ? <Navigate to="/profile" /> : <LoginPage />}
      />
      <Route
        path="/profile"
        element={status === 'authenticated' ? <ProfilePage /> : <Navigate to="/login" />}
      />
      <Route path="*" element={<Navigate to={status === 'authenticated' ? '/profile' : '/login'} />} />
    </Routes>
  );
}
```

`frontend/src/main.jsx`:

```jsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { store } from './app/store';
import { AppRouter } from './app/router';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <AppRouter />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>,
);
```

### Perfil y reemplazo de foto desde React

`frontend/src/features/profile/ProfilePage.jsx`:

```jsx
import { useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { calendarApi } from '../../api/calendarApi';
import { loginSuccess } from '../auth/authSlice';
import { startLogout } from '../auth/authThunks';

export function ProfilePage() {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.auth.user);
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Elige una imagen JPEG, PNG o WebP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('La imagen debe pesar 5 MB o menos.');
      event.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('photo', file);
    setBusy(true);
    setError('');

    try {
      const { data } = await calendarApi.put('/profile/photo', formData);
      dispatch(loginSuccess({
        ...user,
        profilePhotoUrl: data.profile.profilePhotoUrl,
      }));
    } catch {
      setError('No se pudo guardar la foto. Inténtalo nuevamente.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };

  return (
    <main>
      <h1>Mi perfil</h1>
      <p>{user?.name} — {user?.email}</p>
      {user?.profilePhotoUrl && (
        <img src={user.profilePhotoUrl} alt="Foto de perfil" width="160" />
      )}
      <button type="button" onClick={() => inputRef.current?.click()} disabled={busy}>
        {busy ? 'Subiendo…' : 'Cambiar foto'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={uploadPhoto}
        hidden
      />
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={() => dispatch(startLogout())}>
        Cerrar sesión
      </button>
    </main>
  );
}
```

No configures manualmente el header `Content-Type` al enviar `FormData`; Axios y el navegador deben generar el boundary multipart correcto. La validación del frontend mejora la experiencia, pero el backend vuelve a validar el archivo y sus límites.

## 12. Cómo se conecta todo

1. El operador configura secretos en `backend/.env`.
2. `npm run db:up` aplica migraciones pendientes.
3. `npm run seed:owner` crea la cuenta única, guardando el hash bcrypt.
4. Express conecta a MongoDB y monta `/api/auth` y `/api/profile`.
5. El propietario introduce email y contraseña en React.
6. El frontend envía `POST /api/auth/login`.
7. El backend valida, compara el hash y devuelve un JWT de duración limitada.
8. React conserva el token y Redux representa el estado autenticado.
9. En solicitudes privadas Axios manda `x-token`; `validarJWT` establece `req.uid`.
10. El perfil se obtiene/actualiza usando ese `uid`; el cliente no escoge la cuenta.
11. Para la foto, el frontend manda `photo` como `multipart/form-data`.
12. La API sube a Cloudinary, persiste URL e ID, y luego elimina el recurso anterior.

## 13. Verificación manual

1. Con la API iniciada, intenta `POST /api/auth/login` con credenciales erróneas: debe responder `401` con mensaje genérico.
2. Inicia sesión con las credenciales del seed: debe devolver `token` y perfil público, nunca `password`.
3. Llama a `GET /api/profile` sin `x-token`: debe responder `401`.
4. Repite con `x-token: <JWT>`: debe devolver el perfil del propietario.
5. Envía `PUT /api/profile/photo` sin archivo, con formato no permitido y con archivo mayor de 5 MB: debe rechazarlo.
6. Sube una imagen válida: debe guardar URL/ID y devolver una URL segura de Cloudinary.
7. Sube otra imagen: debe actualizar la foto y eliminar la anterior de Cloudinary.
8. Recarga el frontend: debe restaurar sesión consultando el endpoint privado.
9. Cierra sesión: se borra el token local y la ruta privada redirige al login.
10. Ejecuta `npm run db:status` y confirma que la migración se registró.

## 14. Consideraciones de seguridad y operación

- Usa HTTPS en producción y limita CORS al dominio del frontend.
- Protege el endpoint de login con rate limiting; considera monitoreo y alertas.
- Usa contraseñas largas, bcrypt con costo apropiado y respuestas de login genéricas.
- Guarda secretos solo en el backend/gestor de secretos y rótalos si fueron publicados.
- No subas `.env`, contraseñas, tokens, ni credenciales de Cloudinary al repositorio.
- Mantén límites de tamaño y formatos en Multer y valida el contenido real de imágenes.
- La URL de Cloudinary se puede mostrar públicamente; `public_id` y credenciales permanecen en el servidor.
- `localStorage` es sencillo, pero un XSS puede leer el JWT. Para una aplicación sensible, evalúa mover la sesión a una cookie `HttpOnly`, `Secure`, `SameSite` y añadir protección CSRF. Si conservas `localStorage`, aplica una política CSP y evita HTML no confiable.
- La comprobación de rutas React solo protege la navegación visual; la autorización real debe estar siempre en la API.
- Al ser una cuenta única, no permitas alta pública ni aceptes un ID de usuario desde el navegador para operaciones de perfil.
- Conserva copias de seguridad y prueba migraciones antes de producción.

## 15. Particularidades del repositorio actual

- La API existente monta autenticación bajo `/api/auth`; `controllers/auth.js` es el controlador importado por `routes/auth.js`.
- El frontend fuente vive en `src/` y usa React, Redux Toolkit, Axios y React Router, pero sus dependencias no aparecen en el `package.json` del backend. Hay un bundle estático en `public/`.
- Hay duplicados con nombres parecidos (`routes/controllers/auth.js` y `middewares/`). Evita importar esos duplicados por accidente; toma como referencia las rutas reales montadas por `index.js`.
- La implementación actual contiene registro público (`POST /api/auth/new`). Para convertirla en cuenta única, quita esa ruta de la API y el formulario de registro del frontend; crea el dueño únicamente con `seed.ts`.
- No reutilices valores de credenciales que aparezcan en archivos de ejemplo. Usa placeholders y rota cualquier secreto que haya podido quedar expuesto.

