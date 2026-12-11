const mongoose = require( 'mongoose' );


const dbConnection = async () => {

  if ( !process.env.DB_CNN ) {
    throw new Error( 'La variable DB_CNN no esta configurada' );
  }

  try {

    await mongoose.connect( process.env.DB_CNN, {
      serverSelectionTimeoutMS: 15000
    } );

    console.log( 'DB Online' );


  } catch ( error ) {
    console.error( `Error al conectar con MongoDB: ${ error.message }` );
    throw error;
  }


};


module.exports = {
  dbConnection
};