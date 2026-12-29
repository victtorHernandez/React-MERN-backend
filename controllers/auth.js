const { response } = require('express');
const bcrypt = require('bcryptjs');
const Usuario = require('../models/Usuario');
const { generarJWT } = require('../helpers/jwt');

const normalizarEmail = ( email = '' ) => email.trim().toLowerCase();
 
const crearUsuario = async(req, res = response ) => {

    const { password } = req.body;
    const email = normalizarEmail(req.body.email);

    try {
        let usuario = await Usuario.findOne({ email }).collation({ locale: 'en', strength: 2 });

        if ( usuario ) {
            return res.status(400).json({
                ok: false,
                msg: 'El usuario ya existe'
            });
        }

        usuario = new Usuario({
            ...req.body,
            name: req.body.name.trim(),
            email
        });
    
        // Encriptar contraseña
        const salt = bcrypt.genSaltSync();
        usuario.password = bcrypt.hashSync( password, salt );


        await usuario.save();

        // Generar JWT
        const token = await generarJWT( usuario.id, usuario.name, usuario.tokenVersion );
    
        res.status(201).json({
            ok: true,
            uid: usuario.id,
            name: usuario.name,
            token
        })
        
    } catch (error) {
        if ( error?.code === 11000 ) {
            return res.status(400).json({
                ok: false,
                msg: 'El usuario ya existe'
            });
        }

        console.log(error)
        res.status(500).json({
            ok: false,
            msg: 'Por favor hable con el administrador'
        });
    }
}


const loginUsuario = async(req, res = response ) => {

    const { password } = req.body;
    const email = normalizarEmail(req.body.email);

    try {
        
        const usuario = await Usuario.findOne({ email }).collation({ locale: 'en', strength: 2 });

        if ( !usuario ) {
            return res.status(401).json({
                ok: false,
                msg: 'Credenciales incorrectas'
            });
        }

        // Confirmar los passwords
        const validPassword = bcrypt.compareSync( password, usuario.password );

        if ( !validPassword ) {
            return res.status(401).json({
                ok: false,
                msg: 'Credenciales incorrectas'
            });
        }

        // Generar JWT
        const token = await generarJWT( usuario.id, usuario.name, usuario.tokenVersion ?? 0 );

        res.json({
            ok: true,
            uid: usuario.id,
            name: usuario.name,
            token
        })


    } catch (error) {
        console.log(error);
        res.status(500).json({
            ok: false,
            msg: 'Por favor hable con el administrador'
        });
    }

}


const revalidarToken = async (req, res = response ) => {

    const { uid, name, tokenVersion } = req;

    try {
        const token = await generarJWT( uid, name, tokenVersion );

        res.json({
            ok: true,
            uid,
            name,
            token
        })
    } catch (error) {
        console.log(error);
        res.status(500).json({
            ok: false,
            msg: 'No se pudo renovar el token'
        });
    }
}

const cerrarSesion = async (req, res = response) => {
    try {
        const usuario = await Usuario.findByIdAndUpdate(
            req.uid,
            { $inc: { tokenVersion: 1 } },
            { new: true }
        );

        if ( !usuario ) {
            return res.status(404).json({
                ok: false,
                msg: 'Usuario no encontrado'
            });
        }

        return res.json({
            ok: true,
            msg: 'Sesión cerrada'
        });
    } catch (error) {
        console.log(error);
        return res.status(500).json({
            ok: false,
            msg: 'No se pudo cerrar la sesión'
        });
    }
}



module.exports = {
    crearUsuario,
    loginUsuario,
    revalidarToken,
    cerrarSesion
}