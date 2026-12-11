const Evento = require('../../models/Evento');

const getEventos = async (req, res) => {

    const eventos = await Evento.find().populate('user', 'name');

    res.json({
        ok: true, 
        eventos
    });


    try {
        const eventos = await Evento.find({ user: req.uid }).sort({ start: 1 });
        return res.json({ ok: true, eventos });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ ok: false, msg: 'Error al obtener los eventos' });
    }
};

const crearEvento = async (req, res) => {
    try {
        const { title, notes, start, end } = req.body;
        const evento = new Evento({
            title,
            notes,
            start,
            end,
            user: req.uid
        }); 

        await evento.save();
        return res.status(201).json({ ok: true, evento });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            ok: false,
            msg: 'Error al crear el evento'
        });
    }
};

const actualizarEvento = async (req, res) => {

    const eventoId = req.params.id;
    const uid = req.uid;
    
    try{
        const evento = await Evento.findById(eventoId);
        
        if(!evento){
            return res.status(404).json({
                ok: false,
                msg: 'Evento no existe con ese idd'
            });
        }

        if(evento.user.toString() !== uid){
            return res.status(401).json({
                ok: false,
                msg: 'Hable con el administrador'
            });
        }   

        const nuevoEvento = {
            ...req.body,
            user: uid
        };

        const eventoActualizado = await Evento.findByIdAndUpdate(
            eventoId,
            nuevoEvento,
            { new: true }
        );

        return res.json({
            ok: true, 
            evento: eventoActualizado
        });


    }catch(error){
        console.log(error);
        return res.status(500).json({
            ok: false,
            msg: 'Hable con el administrador'
        });
    }
};

const eliminarEvento = async (req, res) => {
    try {
        const evento = await Evento.findOneAndDelete({
            _id: req.params.id,
            user: req.uid
        });

        if (!evento) {
            return res.status(404).json({ ok: false, msg: 'Evento no encontrado' });
        }

        return res.json({ ok: true, evento });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ ok: false, msg: 'Error al eliminar el evento' });
    }
};

module.exports = {
    getEventos,
    crearEvento,
    actualizarEvento,
    eliminarEvento
};