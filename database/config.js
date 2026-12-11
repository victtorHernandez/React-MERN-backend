const mongoose = require('mongoose');


const dbConnection = async() => {
    const mongoUri = process.env.DB_CNN;

    if (!mongoUri) {
        throw new Error(
            'Error a la hora de inicializar BD: falta la variable de entorno DB_CNN'
        );
    }

    try {
        await mongoose.connect(mongoUri, {
            serverSelectionTimeoutMS: 30000
        });

        console.log('DB Online');
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(
            `Error a la hora de inicializar BD: ${reason}`,
            { cause: error }
        );
    }
}


module.exports = {
    dbConnection
}