const mongoose = require('mongoose');

const dbConnection = async() => {
    const mongoUri =
        process.env.DB_CNN ||
        process.env.MONGODB_URI ||
        process.env.MONGO_URL;

    if (!mongoUri) {
        throw new Error(
            'Error a la hora de inicializar BD: falta DB_CNN, MONGODB_URI o MONGO_URL'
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