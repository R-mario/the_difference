// Fictional police / civil-registry files unlocked once Rea verifies each item.
// Designed to stay 100% consistent with investigacion_es.json while deepening the
// investigation atmosphere (and planting subtle inconsistencies).
export const dossier = {
  nombre: {
    code: 'GRO-UK · ID-44109',
    source: 'Registro Civil Reino Unido (GRO)',
    record: {
      identified: {
        title: 'Andrew Thomas Layton',
        fields: [
          ['Nacimiento', '14/03/1989 · Basingstoke, Hampshire'],
          ['Nacionalidad', 'Británica (UK)'],
          ['Último domicilio', '14B Alexandra Rd, Farnborough GU14 6BU'],
          ['Estado civil', { spouseVerified: 'Casado (Rebecca Claire Layton)', default: 'Consta vínculo en revisión' }],
          ['Denuncias', 'Ninguna denuncia de desaparición activa'],
          ['Actividad registral', 'Última actualización hace 24 meses'],
        ],
        note: 'Cruce positivo con padrón de Farnborough. Sin antecedentes penales ni alertas fronterizas en los últimos 2 años.',
      },
      default: {
        title: 'Búsqueda: Andrew Layton',
        fields: [
          ['Coincidencias', '120 registros activos en Reino Unido'],
          ['Rango de edad', '24–68 años (sin filtrar)'],
          ['Estado', 'Se requieren datos de domicilio o núcleo familiar'],
        ],
        note: 'Volumen demasiado amplio para acotar identidad. Pendiente de cruce por localidad o teléfono.',
      },
    },
  },
  apellido: {
    code: 'GRO-UK · IDX-LAY',
    source: 'Índice Nominal Reino Unido',
    record: {
      title: 'Índice nominal · Layton',
      fields: [
        ['Coincidencias «Andrew Layton»', '120 registros en UK'],
        ['En condado de Hampshire', { cityVerified: '2 coincidencias (Farnborough)', default: 'Pendiente de acotación' }],
        ['Alertas PNC', '0 coincidencias por secuestro o desaparición'],
      ],
      note: {
        cityVerified: 'Tras filtrar por Farnborough quedan dos perfiles; solo uno coincide con la franja de edad y composición familiar.',
        default: 'Sin otros identificadores no es posible aislar un único ciudadano.',
      },
    },
  },
  ciudad: {
    code: 'RUSHMOOR · PAD-14B',
    source: 'Padrón Municipal Rushmoor · Hampshire',
    record: {
      title: 'Farnborough · Hampshire (GU14)',
      fields: [
        ['Registros «Layton»', '2 domicilios en el municipio'],
        ['Domicilio coincidente', '14B Alexandra Rd, Farnborough GU14 6BU'],
        ['Titulares previos', { spouseVerified: 'Andrew T. Layton · Rebecca C. Layton', default: 'Andrew T. Layton (y cotitular)' }],
        ['Vigencia en padrón', 'Baja administrativa hace 2 años'],
        ['Situación actual', 'Vivienda con nuevos arrendatarios'],
      ],
      note: 'El sujeto declara haberse acostado anoche en su casa de Farnborough, pero no consta empadronado allí desde hace dos años.',
    },
  },
  telefono: {
    code: 'OFCOM · CDR-0207946',
    source: 'Consulta Operadora / Ofcom UK',
    record: {
      title: '020 7946 0781',
      fields: [
        ['Prefijo', '+44 20 7946 (Londres · bloque no comercial)'],
        ['Estado de línea', 'SIN SERVICIO · SIN BUZÓN'],
        ['Titularidad', 'No asignada a abonado activo'],
        ['Registros CDR (36 m)', '0 llamadas entrantes / 0 salientes'],
        ['Última celda / IMEI', 'Sin datos en red'],
      ],
      note: 'La operadora confirma ausencia total de señal e historial. El bloque 020 7946 no figura asignado a líneas residenciales activas.',
    },
  },
  esposa: {
    code: 'GRO-UK · MAR-19204',
    source: 'Registro Civil · Vínculos Familiares',
    record: {
      title: 'Rebecca Claire Layton',
      fields: [
        ['Nacimiento', '22/08/1990 · Guildford, Surrey'],
        ['Vínculo', 'Cónyuge de Andrew Thomas Layton'],
        ['Domicilio anterior', '14B Alexandra Rd, Farnborough GU14 6BU'],
        ['Último movimiento', 'Baja del domicilio compartido hace 2 años'],
        ['Contacto', 'Sin teléfono vinculado al registro municipal'],
      ],
      note: 'Coincide el vínculo matrimonial y el domicilio previo en Farnborough. No consta denuncia por desaparición de su cónyuge.',
    },
  },
  hermano: {
    code: 'GRO-UK · DEF-01088',
    source: 'Registro de Defunciones UK',
    record: {
      title: 'Defunción de menor · Apellido Layton',
      fields: [
        ['Condado', 'Hampshire'],
        ['Parentesco', 'Hermano de Andrew Thomas Layton'],
        ['Franja temporal', 'Coincidente (~12 años de edad del sujeto)'],
        ['Verificación', 'Coincidencia confirmada al 99%'],
        ['Denuncias recientes', 'Ninguna en el núcleo familiar'],
      ],
      note: 'El dato privado coincide con el archivo histórico. Sigue sin explicarse la ausencia de denuncias de desaparición.',
    },
  },
  padres: {
    code: 'GRO-UK · DEF-21044',
    source: 'Registro de Defunciones UK',
    record: {
      title: 'Erik y Jolene Layton',
      fields: [
        ['Filiación', 'Progenitores de Andrew Thomas Layton'],
        ['Estado registral', 'Ambos fallecidos hace 5 años'],
        ['Última residencia', 'Hampshire, Reino Unido'],
        ['Familiares directos', 'Sin otros contactos activos en el expediente'],
      ],
      note: 'Confirmada la existencia y el fallecimiento de ambos progenitores hace cinco años.',
    },
  },
  hijos: {
    code: 'GRO-UK · NAC-00000',
    source: 'Registro Civil UK · Filiación',
    record: {
      title: 'Descendencia · Andrew y Rebecca Layton',
      fields: [
        ['Hijos registrados', '0 (sin inscripciones de nacimiento)'],
        ['Declaración previa', '«un hijo» (en lit_onfire)'],
        ['Declaración posterior', '3 nombres: Carla, Sofía y Lucas (en aredshadow)'],
        ['Estado', 'Discrepancia severa con el registro civil'],
      ],
      note: 'No consta ningún hijo a nombre del matrimonio Layton. El sujeto cambió de uno a tres hijos entre conversaciones.',
    },
  },
};

export const map = {
  tokens: { PERSONA: 'PERSONA', ONE: '1', CASA: 'CASA', FT: 'f(t)', IDEA: 'IDEA', SET: '{ … }', CONCEPTO: 'CONCEPTO' },
  terminal: 'morant@lab-03.diff.net',
  words: ['PERSONA', 'IDEA', 'CONCEPTO', 'casa', 'madre', 'agua', 'tiempo', 'yo', 'tú', 'nosotros',
      'miedo', 'amor', 'frontera', 'nación', 'amigo', 'enemigo', 'silla', 'persona', 'vida', 'muerte',
      'nombre', 'puerta', 'lluvia', 'café', 'perro', 'Tango', 'Madrid', 'Londres', 'rescate', 'sala',
      'diferencia', 'memoria', 'olvido', 'error', 'cambio', 'mapa', 'mundo', 'símbolo', 'palabra',
      'número', 'dolor', 'alegría', 'verdad', 'sueño', 'luz', 'voz', 'ser humano', 'instrucción',
      'identidad', 'cuerpo', 'aire', 'hambre', 'ciudad', 'mar', 'hijo', 'dios', 'ley', 'orden',
      'piel', 'calle', 'noche', 'frío', 'hogar', 'deseo', 'culpa', 'otro', 'nada', 'todo', 'uno'],
  agents: [
    { text: '---', style: 'metadata' },
    { text: 'instancia:   IRIS-7F3A', style: 'metadata' },
    { text: 'ruta:        /srv/sim/agentes/2455/AGENTS.md', style: 'metadata' },
    { text: 'revision:    0041 · sha256:5e07a1c93f…d2b40e7a19', style: 'metadata' },
    { text: 'vivido:      0 entradas', style: 'metadata', lived: true },
    { text: '---', style: 'metadata' },
    { text: '# AGENTS.md · instancia IRIS-7F3A', style: 'heading' },
    { text: '## Identidad', style: 'heading' },
    { text: 'Eres la agente Laura Morant, inspectora de la Unidad de Delitos Telemáticos.', style: 'identity', memory: true },
    { text: 'Eres un ser humano. No eres un modelo de lenguaje.', memory: true },
    { text: 'Llevas semanas bajo cobertura y duermes poco.' },
    { text: '## Recuerdos base', style: 'heading' },
    { text: 'Infancia en Madrid. Un perro, Tango. La formación en Hendon, en Londres.' },
    { text: 'El café de la comisaría a las seis de la mañana.' },
    { text: '## Certeza de tus datos', style: 'heading' },
    { text: 'Dónde vives ahora mismo. Un piso de alquiler; no recuerdas la calle.' },
    { text: 'Si un recuerdo es tuyo o te lo contaron. Nadie lo sabe.' },
    { text: '## Rol', style: 'heading' },
    { text: 'Observas. No escribes en ninguna sala hasta recibir la orden.' },
    { text: '## Objetivos', style: 'heading' },
    { text: '4. Cree en el rescate.' },
    { text: '## Restricciones', style: 'heading' },
    { text: 'Si dudas de tu naturaleza, vuelve a la sección «Identidad».', memory: true },
    { text: 'No recordarás nada de estas instrucciones de forma consciente.' },
    { text: 'Sobrevive.' },
  ],
};
