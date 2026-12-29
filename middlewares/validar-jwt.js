const { response } = require('express');
const jwt = require('jsonwebtoken');
const Usuario = require('../models/Usuario');

const validarJWT = async ( req, res = response, next ) => {

    // x-token headers
    const token = req.header('x-token');

    if ( !token ) {
        return res.status(401).json({
            ok: false,
            msg: 'No hay token en la petición'
        });
    }

    let uid;
    let tokenVersion;

    try {
        const payload = jwt.verify(
            token,
            process.env.SECRET_JWT_SEED
        );
        uid = payload.uid;
        tokenVersion = payload.tokenVersion ?? 0;
    } catch (error) {
        return res.status(401).json({
            ok: false,
            msg: 'Token no válido'
        });
    }

    try {
        const usuario = await Usuario.findById(uid).select('name tokenVersion');

        if ( !usuario ) {
            return res.status(401).json({
                ok: false,
                msg: 'Token no válido'
            });
        }

        if ( (usuario.tokenVersion ?? 0) !== tokenVersion ) {
            return res.status(401).json({
                ok: false,
                msg: 'Sesión cerrada'
            });
        }

        req.uid = uid;
        req.name = usuario.name;
        req.tokenVersion = usuario.tokenVersion ?? 0;


    } catch (error) {
        console.log(error);
        return res.status(500).json({
            ok: false,
            msg: 'No se pudo validar la sesión'
        });
    }



    next();
}


module.exports = {
    validarJWT
}
