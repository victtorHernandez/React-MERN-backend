const jwt = require('jsonwebtoken');

const generarJWT = ( uid, name, tokenVersion = 0 ) => {

    return new Promise( (resolve, reject) => {

        const payload = { uid, name, tokenVersion };

        jwt.sign( payload, process.env.SECRET_JWT_SEED, {
            expiresIn: '2h'
        }, (err, token ) => {

            if ( err ){
                console.log(err);
                return reject('No se pudo generar el token');
            }

            resolve( token );

        })


    })
}



module.exports = {
    generarJWT
}


