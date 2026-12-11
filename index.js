const express = require('express');
require('dotenv').config();
const cors = require('cors');
const { dbConnection } = require('./database/config');

// Crear el servidor de express
const app = express();

// Base de datos
const startServer = async () => {
    try {
        await dbConnection();
    } catch (error) {
        console.error(error);
        process.exit(1);
    }

    // CORS
    app.use(cors())

    // Directorio Público
    app.use( express.static('public') );

    // Lectura y parseo del body
    app.use( express.json() );

    // Rutas
    app.use('/api/auth', require('./routes/auth') );
    app.use('/api/events', require('./routes/events') );

    // Escuchar peticiones
    const port = process.env.PORT || 4002;

    app.listen(port, '0.0.0.0', () => {
        console.log(`Servidor corriendo en puerto ${port}`);
    });
};

startServer();






