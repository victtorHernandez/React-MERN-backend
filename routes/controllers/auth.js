//Estas son las funciones que tengo definidaS


const {response} = require('express');
const {validationResult} = require('express-validator');
const Usuario = require('../../models/Usuario');
//bcryptjs es para conveertir las contrasenas en hash y asi bien bacano
const bcrypt = require('bcryptjs');

const {generarJWT} = require('../../helpers/jwt');



const crearUsuario = async (req, res = response) =>{

    try{
        const { email, password } = req.body;


        const usuarioExistente = await Usuario.findOne({ email });

        if(usuarioExistente) {
            return res.status(400).json({
                ok: false,
                msg: 'Un usuario existe con ese correo'
            });
        }

        const usuario = new Usuario(req.body);
        const salt = await bcrypt.genSalt(10);
        usuario.password = await bcrypt.hash(password, salt);
        await usuario.save();

        const token = await generarJWT(usuario.id, usuario.name, );

        return res.status(201).json({
            ok: true,
            uid: usuario.id,
            name: usuario.name,
            token
        })


    }catch(error){
        if (error?.code === 11000 && error?.keyPattern?.email) {
            return res.status(400).json({
                ok: false,
                msg: 'Un usuario existe con ese correo'
            });
        }

        res.status(500).json({
            ok:false, 
            msg: 'Por favor hable con el administrador' 
        })
    }



}





const loginUsuario = async (req, res = response) =>{
    
    const { email, password } = req.body; 
    

    try{
        const usuario = await Usuario.findOne({ email });

        if(!usuario){
            return res.status(400).json({
                ok:false,
                msg: 'El usuario no existe con ese email'
            });
        }
        const validPassword = await bcrypt.compare(password, usuario.password);

        if(!validPassword){
            return res.status(400).json({
                ok:false,
                msg: 'password incorrecto'
            });
        }

        const token = await generarJWT(usuario.id, usuario.name, );


        return res.json({
            ok: true,
            uid: usuario.id,
            name: usuario.name,
            token
        });
    }catch(error){
        console.error(error);
        return res.status(500).json({
            ok: false,
            msg: 'Error al iniciar sesión'
        });

    }
    
    
};


const revalidarToken = async(req, res = response) =>{
    
    const {uid, name} = req;

    //generar un nuevoo jwt y retornarlo en esta peticion

    //generara un nuevo token
    const token = await generarJWT(uid, name);

    res.json({
        ok: true,
        token
    });
};



module.exports = {
        crearUsuario,
        loginUsuario,
        revalidarToken
};