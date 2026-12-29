const path = require( 'path' );

const express = require( 'express' );
require( 'dotenv' ).config();
const cors = require( 'cors' );
const mongoose = require( 'mongoose' );
const { dbConnection } = require( './database/config' );

// Crear el servidor de express
const app = express();

// CORS
app.use( cors() );

// Directorio Público
app.use( express.static( 'public' ) );

// Lectura y parseo del body
app.use( express.json() );

// Rutas
app.use( '/api/auth', require( './routes/auth' ) );
app.use( '/api/events', require( './routes/events' ) );

app.get( '/health', ( req, res ) => {
  res.status( 200 ).json( { ok: true } );
} );

app.get( '/ready', ( req, res ) => {
  if ( mongoose.connection.readyState !== 1 ) {
    return res.status( 503 ).json( {
      ok: false,
      msg: 'La base de datos no esta disponible'
    } );
  }

  res.status( 200 ).json( { ok: true } );
} );

app.use( '*', ( req, res ) => {
  res.sendFile( path.join( __dirname, 'public/index.html' ) );
} );


const connectDatabaseWithRetry = async () => {
  try {
    await dbConnection();
  } catch ( error ) {
    if ( error.message.includes( 'DB_CNN no esta configurada' ) ) {
      console.error( 'DB_CNN no esta configurada. Las rutas que usan MongoDB no funcionaran.' );
      return;
    }

    console.error( 'No se pudo conectar con MongoDB. Reintentando en 5 segundos.' );
    setTimeout( connectDatabaseWithRetry, 5000 );
  }
};

if ( !process.env.SECRET_JWT_SEED ) {
  console.error( 'SECRET_JWT_SEED no esta configurada. Login y registro no podran generar tokens.' );
}

const port = Number( process.env.PORT ) || 3000;
const server = app.listen( port, '0.0.0.0', () => {
  console.log( `Servidor corriendo en puerto ${ port }` );
} );

server.on( 'error', ( error ) => {
  console.error( `No se pudo abrir el puerto ${ port }: ${ error.message }` );
  process.exit( 1 );
} );

connectDatabaseWithRetry();






