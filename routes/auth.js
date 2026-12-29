/*
    Rutas de Usuarios / Auth
    host + /api/auth
*/
const { Router } = require('express');
const { check } = require('express-validator');
const { rateLimit } = require('express-rate-limit');
const { validarCampos } = require('../middlewares/validar-campos');
const { crearUsuario, loginUsuario, revalidarToken, cerrarSesion } = require('../controllers/auth');
const { validarJWT } = require('../middlewares/validar-jwt');


const router = Router();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        ok: false,
        msg: 'Demasiados intentos. Intente nuevamente más tarde'
    }
});

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
        ok: false,
        msg: 'Demasiados registros. Intente nuevamente más tarde'
    }
});


router.post(
    '/new', 
    registerLimiter,
    [ // middlewares
        check('name', 'El nombre es obligatorio').trim().not().isEmpty(),
        check('email', 'El email es obligatorio').trim().isEmail(),
        check('password', 'El password debe de ser de 6 caracteres').isLength({ min: 6 }),
        validarCampos
    ],
    crearUsuario 
);

router.post(
    '/',
    loginLimiter,
    [
        check('email', 'El email es obligatorio').trim().isEmail(),
        check('password', 'El password debe de ser de 6 caracteres').isLength({ min: 6 }),
        validarCampos
    ],
    loginUsuario 
);


router.get('/renew', validarJWT ,revalidarToken );
router.post('/logout', validarJWT, cerrarSesion);




module.exports = router;