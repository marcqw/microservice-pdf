import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { PDFDocument } from 'pdf-lib';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

const app = new Hono();

// Définir les chemins des dossiers
const TEMPLATES_DIR = join(process.cwd(), 'templates');
const OUTPUT_DIR = join(process.cwd(), 'output');

// Créer le dossier output s'il n'existe pas
if (!existsSync(OUTPUT_DIR)) {
  await mkdir(OUTPUT_DIR, { recursive: true });
}

// Route principale de personnalisation
app.post('/customize-pdf', async (c) => {
  try {
    const { templateName, outputName, fields } = await c.req.json();
    
    // Validation des paramètres
    if (!templateName || !outputName || !fields) {
      return c.json({ 
        success: false, 
        error: 'Paramètres manquants: templateName, outputName, fields requis' 
      }, 400);
    }
    
    // Construire les chemins complets
    const templatePath = join(TEMPLATES_DIR, templateName);
    const outputPath = join(OUTPUT_DIR, outputName);
    
    // Vérifier si le template existe
    if (!existsSync(templatePath)) {
      return c.json({ 
        success: false, 
        error: `Template non trouvé: ${templateName}` 
      }, 404);
    }
    
    // Charger le PDF existant
    const existingPdfBytes = await readFile(templatePath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    
    // Récupérer le formulaire
    const form = pdfDoc.getForm();
    
    // Personnaliser les champs
    Object.keys(fields).forEach(fieldName => {
      try {
        const field = form.getTextField(fieldName);
        field.setText(String(fields[fieldName]));
      } catch (error) {
        console.warn(`Champ non trouvé ou erreur: ${fieldName}`, error.message);
      }
    });
    
    // Option: aplatir le formulaire (rendre les champs non modifiables)
    // form.flatten();
    
    // Sauvegarder le PDF modifié
    const pdfBytes = await pdfDoc.save();
    await writeFile(outputPath, pdfBytes);
    
    return c.json({ 
      success: true, 
      message: 'PDF personnalisé avec succès',
      templateUsed: templateName,
      outputPath: outputPath,
      fieldsProcessed: Object.keys(fields).length
    });
    
  } catch (error) {
    console.error('Erreur:', error);
    return c.json({ 
      success: false, 
      error: error.message 
    }, 500);
  }
});

// Route pour lister les templates disponibles
app.get('/templates', async (c) => {
  try {
    const { readdir } = await import('fs/promises');
    const files = await readdir(TEMPLATES_DIR);
    const pdfFiles = files.filter(file => file.endsWith('.pdf'));
    
    return c.json({
      success: true,
      templates: pdfFiles,
      count: pdfFiles.length
    });
  } catch (error) {
    return c.json({ 
      success: false, 
      error: error.message 
    }, 500);
  }
});

// Route pour obtenir les champs d'un template
app.get('/templates/:name/fields', async (c) => {
  try {
    const templateName = c.req.param('name');
    const templatePath = join(TEMPLATES_DIR, templateName);
    
    if (!existsSync(templatePath)) {
      return c.json({ 
        success: false, 
        error: `Template non trouvé: ${templateName}` 
      }, 404);
    }
    
    const existingPdfBytes = await readFile(templatePath);
    const pdfDoc = await PDFDocument.load(existingPdfBytes);
    const form = pdfDoc.getForm();
    const fields = form.getFields();
    
    const fieldsList = fields.map(field => ({
      name: field.getName(),
      type: field.constructor.name
    }));
    
    return c.json({
      success: true,
      template: templateName,
      fields: fieldsList,
      count: fieldsList.length
    });
    
  } catch (error) {
    return c.json({ 
      success: false, 
      error: error.message 
    }, 500);
  }
});

// Route de
