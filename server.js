require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');

const app = express();

// =====================
// CONFIGURACIÓN
// =====================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// =====================
// CONEXIÓN A MONGODB
// =====================
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log(" Conectado a MongoDB"))
  .catch(err => console.log(" Error MongoDB:", err));

// =====================
// MODELO
// =====================
const DonationSchema = new mongoose.Schema({
  nombre: String,
  email: String,
  monto: Number,
  institucion: String,
  mensaje: String,
  fecha: { type: Date, default: Date.now }
});

const Donation = mongoose.model("Donation", DonationSchema);

// =====================
// CONFIGURACIÓN DE NODEMAILER
// =====================
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// =====================
// RUTA DONACIONES
// =====================
app.post("/api/donaciones", async (req, res) => {
  try {
    const datos = req.body;
    const nuevaDonacion = new Donation(datos);
    await nuevaDonacion.save();
    console.log(" 1. Datos guardados en Mongo");

    // --- GENERAR EL PDF ---
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape' });
    let buffers = [];
    doc.on('data', buffers.push.bind(buffers));
    
    doc.on('end', async () => {
      try {
        const pdfData = Buffer.concat(buffers);

        // --- ENVIAR EL CORREO ---
        console.log("📧 2. Intentando enviar correo a:", datos.email);
        const mailOptions = {
          from: `"Certificados TEC" <${process.env.EMAIL_USER}>`,
          to: datos.email,
          subject: ` ¡Gracias ${datos.nombre}! Tu certificado adjunto`,
          html: `<h2>¡Hola ${datos.nombre}!</h2><p>Gracias por apoyar a <b>${datos.institucion}</b>. Adjunto encontrarás tu certificado de donación.</p>`,
          attachments: [{ filename: `Certificado_${datos.nombre}.pdf`, content: pdfData }]
        };

        await transporter.sendMail(mailOptions);
        console.log(" 3. Correo enviado con éxito");

        // Respondemos al frontend para que redirija
        res.status(200).json({ mensaje: "Donación exitosa y correo enviado" });

      } catch (mailError) {
        console.error(" Error enviando mail:", mailError);
        // Respondemos con éxito aunque falle el mail para que la página no se trabe
        res.status(200).json({ mensaje: "Guardado, pero falló el envío del correo" });
      }
    });

    // --- DISEÑO DEL PDF (CORREGIDO SIN .ITALIC) ---
    doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40).lineWidth(8).stroke('#003399');
    
    doc.fillColor('#003399').fontSize(40).font('Helvetica-Bold').text('CERTIFICADO DE DONACIÓN', { align: 'center' }, 120);
    doc.moveDown();
    doc.fillColor('#000').fontSize(20).font('Helvetica').text('Se otorga el presente reconocimiento a:', { align: 'center' });
    doc.moveDown();
    
    // Aquí usamos Helvetica-Oblique para la cursiva
    doc.fontSize(35).font('Helvetica-Oblique').text(datos.nombre, { align: 'center' }); 
    
    doc.moveDown();
    doc.font('Helvetica').fontSize(18).text(`Por su valiosa contribución a: ${datos.institucion}`, { align: 'center' });
    doc.fontSize(16).text(`Monto: $${datos.monto} MXN`, { align: 'center' });
    doc.moveDown(2);
    doc.fontSize(12).text(`Fecha: ${new Date().toLocaleDateString()}`, { align: 'center' });
    
    doc.end(); // Finalizar el documento

  } catch (error) {
    console.error("Error general en la ruta:", error);
    res.status(500).json({ mensaje: "Error interno del servidor" });
  }
});

// =====================
// RUTA PRINCIPAL
// =====================
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// =====================
// PUERTO
// =====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(` Servidor corriendo en http://localhost:${PORT}`);
});