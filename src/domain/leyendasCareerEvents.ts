import type { LeyendasEventOption, LeyendasGameEvent } from './leyendasEngine';

interface CompactEventSpec {
  id: string;
  tag: string;
  title: string;
  description: string;
  optA: {
    label: string;
    hint: string;
    ovrDelta: number;
    gpaDelta: number;
    statBonus: number;
    teamOvrBoost?: number;
    injuryChance?: number;
    successChance?: number;
    altOvrDelta?: number;
    altGpaDelta?: number;
    outcomeSuccess: string;
    outcomeFail?: string;
  };
  optB: {
    label: string;
    hint: string;
    ovrDelta: number;
    gpaDelta: number;
    statBonus: number;
    teamOvrBoost?: number;
    injuryChance?: number;
    successChance?: number;
    altOvrDelta?: number;
    altGpaDelta?: number;
    outcomeSuccess: string;
    outcomeFail?: string;
  };
}

function makeCareerEvent(spec: CompactEventSpec): LeyendasGameEvent {
  const options: LeyendasEventOption[] = [
    { id: `${spec.id}-a`, ...spec.optA },
    { id: `${spec.id}-b`, ...spec.optB },
  ];
  return {
    id: spec.id,
    category: 'CARRERA',
    tag: spec.tag,
    title: spec.title,
    description: spec.description,
    options,
  };
}

function buildList(specs: CompactEventSpec[]): LeyendasGameEvent[] {
  return specs.map(makeCareerEvent);
}

export const CAREER_EXCLUSIVE_EVENTS: Record<string, LeyendasGameEvent[]> = {
  'Agronomía': buildList([
    {
      id: 'ev-agro-1',
      tag: 'AGRONOMÍA · CAMPO MAQUEHUE',
      title: 'Salida a terreno en Maquehue antes del clásico',
      description: 'Tuviste jornada completa de análisis de suelos y cultivos en el Campo Experimental Maquehue justo antes de jugar.',
      optA: {
        label: 'Ir directo con botas y barro al partido',
        hint: '+2 OVR · +2 stats · 15% fatiga',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2, injuryChance: 0.15,
        outcomeSuccess: 'Llegaste con pura resistencia de campo y corriste más que nadie en la cancha.',
      },
      optB: {
        label: 'Cerrar bien el informe de suelos y dosificar',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 0,
        outcomeSuccess: 'Aprobaste el informe de Maquehue con distinción y entraste fresco al cierre.',
      },
    },
    {
      id: 'ev-agro-2',
      tag: 'AGRONOMÍA · FITOPATOLOGÍA',
      title: 'Cosecha experimental bajo temporal en la Araucanía',
      description: 'El invernadero UFRO necesita rescate de muestras agrícolas la misma tarde que entrenas balón detenido.',
      optA: {
        label: 'Organizar cuadrilla con compañeros del plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Salvaron el ensayo agrícola en equipo y llegaron con la mística por las nubes.',
      },
      optB: {
        label: 'Priorizar el entrenamiento táctico bajo lluvia',
        hint: '+2 OVR · -0.15 GPA',
        ovrDelta: 2, gpaDelta: -0.15, statBonus: 2,
        outcomeSuccess: 'Dominaste el terreno barroso y fuiste figura de la fecha.',
      },
    },
    {
      id: 'ev-agro-3',
      tag: 'AGRONOMÍA · RIEGO Y PRADERAS',
      title: 'Evaluación del césped de la Cancha 1 UFRO',
      description: 'Tu profesor de manejo de praderas te pide estudiar el drenaje de la cancha principal del Intercarreras.',
      optA: {
        label: 'Usar los datos para detectar las zonas rápidas del campo',
        hint: '+2 OVR · +0.25 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 1,
        outcomeSuccess: 'Conocías cada bote y sector firme de la cancha: jugaste dos tiempos adelantado.',
      },
      optB: {
        label: 'Entregar el estudio completo a Deportes UFRO',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Tu informe destacó en la facultad y aseguró un excelente promedio.',
      },
    },
  ]),

  'Biotecnología': buildList([
    {
      id: 'ev-biot-1',
      tag: 'BIOTECNOLOGÍA · LAB BIOREN',
      title: 'Cultivo celular crítico en BIOREN-UFRO',
      description: 'Un experimento de biología molecular exige monitoreo nocturno en BIOREN la víspera de una fecha clave.',
      optA: {
        label: 'Turnarte en el laboratorio y entrenar al amanecer',
        hint: '+2 OVR · +0.2 GPA · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1, injuryChance: 0.12,
        outcomeSuccess: 'El cultivo prosperó sin contaminación y en cancha estuviste impecable.',
      },
      optB: {
        label: 'Asegurar el protocolo y guardar piernas para el segundo tiempo',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Resultados listos para seminario y piernas frescas para el cierre.',
      },
    },
    {
      id: 'ev-biot-2',
      tag: 'BIOTECNOLOGÍA · FERMENTACIÓN',
      title: 'Bebida isotónica formulada en laboratorio',
      description: 'Junto a tu grupo de bioquímica aplicada diseñaste una fórmula de hidratación natural para el plantel.',
      optA: {
        label: 'Probar la fórmula con todo el equipo en la semana',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'Cero calambres en el segundo tiempo: todo el plantel voló físicamente.',
      },
      optB: {
        label: 'Presentar la patente estudiantil en feria UFRO',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Ganaste mención en innovación biotecnológica y mantuviste tu nivel.',
      },
    },
    {
      id: 'ev-biot-3',
      tag: 'BIOTECNOLOGÍA · GENÓMICA',
      title: 'Congreso de Biotecnología del Sur',
      description: 'Te invitan a exponer un póster científico en la misma semana de los cruces decisivos.',
      optA: {
        label: 'Exponer en la mañana y jugar el partido en la tarde',
        hint: '+2 OVR · +0.3 GPA (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.3, statBonus: 2, successChance: 0.78, altOvrDelta: 0, altGpaDelta: 0.1,
        outcomeSuccess: 'Brillaste frente al jurado científico y luego en la cancha del campus.',
        outcomeFail: 'El desgaste mental de la ponencia te pasó factura en los minutos finales.',
      },
      optB: {
        label: 'Delegar la exposición para concentrarte en el torneo',
        hint: '+2 OVR · -0.15 GPA',
        ovrDelta: 2, gpaDelta: -0.15, statBonus: 2,
        outcomeSuccess: 'Llegaste enfocado al 100% y marcaste diferencias desde el primer minuto.',
      },
    },
  ]),

  'Ingeniería en Recursos Naturales': buildList([
    {
      id: 'ev-irn-1',
      tag: 'RECURSOS NATURALES · CORDILLERA',
      title: 'Terreno de ecología en Parque Conguillío',
      description: 'Tres días de muestreo forestal y senderos en altura te dejaron unas piernas de acero antes de volver a Temuco.',
      optA: {
        label: 'Aprovechar el fondo físico para presionar todo el partido',
        hint: '+2 OVR · +2 stats · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2, injuryChance: 0.12,
        outcomeSuccess: 'Parecías tener un pulmón extra: agotaste por completo a tu marca.',
      },
      optB: {
        label: 'Hacer descarga muscular y afinar el informe de campo',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Recuperaste tono muscular y cerraste un informe sobresaliente.',
      },
    },
    {
      id: 'ev-irn-2',
      tag: 'RECURSOS NATURALES · SIG',
      title: 'Mapas geoespaciales del Campus UFRO',
      description: 'Tienes entrega de Sistemas de Información Geográfica justo cuando el DT pide planificar jugadas.',
      optA: {
        label: 'Modelar mapas de calor de tu equipo en QGIS',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Tu mapa de calor reveló los huecos del rival y el DT lo usó en la charla.',
      },
      optB: {
        label: 'Terminar las capas SIG antes del entreno',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 0,
        outcomeSuccess: 'Entrega limpia y sin trasnoche, listo para rendir el fin de semana.',
      },
    },
    {
      id: 'ev-irn-3',
      tag: 'RECURSOS NATURALES · SUSTENTABILIDAD',
      title: 'Campaña Cancha Limpia en Intercarreras',
      description: 'Lideras una iniciativa de reciclaje y puntos verdes durante las jornadas masivas de Intercarreras.',
      optA: {
        label: 'Sumar a tu club como embajadores del campus',
        hint: '+1 OVR · +1 OVR equipo · +2 stats',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'Toda la hinchada se sumó y el ambiente en la galería impulsó al equipo.',
      },
      optB: {
        label: 'Coordinar desde temprano y enfocarte en tu preparación',
        hint: '+2 OVR · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1,
        outcomeSuccess: 'Gestión impecable y una presentación sólida en cancha.',
      },
    },
  ]),

  'Contador Público y Auditor': buildList([
    {
      id: 'ev-cpa-1',
      tag: 'CONTADOR AUDITOR · BALANCE',
      title: 'Auditoría de cuotas y camisetas del club',
      description: 'Los fondos para indumentaria nueva y arbitrajes no cuadran antes del inicio de la segunda rueda.',
      optA: {
        label: 'Ordenar las cuentas y conseguir equipamiento pro',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Cuadraste hasta el último peso y el plantel estrenó indumentaria oficial.',
      },
      optB: {
        label: 'Delegar la tesorería y estudiar Tributaria',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Te luciste en el certamen de Tributaria y mantuviste tu ritmo en cancha.',
      },
    },
    {
      id: 'ev-cpa-2',
      tag: 'CONTADOR AUDITOR · IFRS',
      title: 'Solemne de Normas Internacionales (IFRS)',
      description: 'La prueba más exigente de la carrera coincide con la previa de un partido directo por clasificación.',
      optA: {
        label: 'Planilla de estudio quirúrgica y entrenar sin faltar',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Cuadraste balance y partido: 6,2 en IFRS y figura indiscutida en cancha.',
        outcomeFail: 'Un asiento contable te quitó el sueño y llegaste falto de chispa.',
      },
      optB: {
        label: 'Priorizar el certamen y entrar en el segundo tiempo',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Aprobaste con holgura y cerraste el partido con frescura.',
      },
    },
    {
      id: 'ev-cpa-3',
      tag: 'CONTADOR AUDITOR · CONTROL DE GESTIÓN',
      title: 'Estadísticas avanzadas del rival',
      description: 'Armas una hoja de cálculo impecable con eficacia de remates, pérdidas y minutos débiles del próximo rival.',
      optA: {
        label: 'Compartir los KPIs en la charla técnica',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo explotó exactamente el flanco que marcaste en tu planilla.',
      },
      optB: {
        label: 'Usarlo para pulir tu propia toma de decisiones',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Subiste tu efectividad al máximo con decisiones frías y rentables.',
      },
    },
  ]),

  'Derecho': buildList([
    {
      id: 'ev-der-1',
      tag: 'DERECHO · EXAMEN ORAL',
      title: 'Interrogación oral de Derecho Civil y Tribunal',
      description: 'Debes defender tu examen oral con código en mano y además el club te pide redactar una apelación reglamentaria.',
      optA: {
        label: 'Aprobar el oral y ganar la apelación del club',
        hint: '+1 OVR · +1 OVR equipo · +0.35 GPA',
        ovrDelta: 1, gpaDelta: 0.35, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Fundamentación impecable: recuperaron un titular clave y aprobaste con distinción.',
      },
      optB: {
        label: 'Enfocarte en tus alegatos y soltar tensiones en cancha',
        hint: '+2 OVR · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Dominaste la sala y después mandaste con carácter dentro de la cancha.',
      },
    },
    {
      id: 'ev-der-2',
      tag: 'DERECHO · PROCESAL',
      title: 'Clínica Jurídica UFRO en semana de clásicos',
      description: 'Tus casos reales en la Clínica Jurídica exigen escritos urgentes justo antes de la fecha decisiva.',
      optA: {
        label: 'Cerrar los escritos al alba y liderar la práctica nocturna',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Disciplina férrea: cumpliste con la clínica y fuiste voz de mando en cancha.',
      },
      optB: {
        label: 'Negociar plazos con tu dupla y cuidar las piernas',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Organización brillante para llegar sin desgaste a la definición.',
      },
    },
    {
      id: 'ev-der-3',
      tag: 'DERECHO · REGLAMENTO INTERCARRERAS',
      title: 'Polémica arbitral y liderazgo de capitanía',
      description: 'Un fallo discutido en la mesa técnica amenaza con sacar de partido a todo tu equipo.',
      optA: {
        label: 'Dialogar con calma reglamentaria con el árbitro',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Tu temple evitó expulsiones, ordenó al plantel y dio vuelta el partido.',
      },
      optB: {
        label: 'Canalizar la bronca en pura intensidad deportiva',
        hint: '+2 OVR · +3 stats · 12% riesgo',
        ovrDelta: 2, gpaDelta: 0.0, statBonus: 3, injuryChance: 0.12,
        outcomeSuccess: 'Respondiste donde importa: jugada decisiva y silencio en la banca rival.',
      },
    },
  ]),

  'Ingeniería Comercial': buildList([
    {
      id: 'ev-ico-1',
      tag: 'ING. COMERCIAL · AUSPICIOS',
      title: 'Gestión de sponsors para el equipo de la carrera',
      description: 'Tienes la chance de cerrar auspicios con locales de Avenida Alemania para financiar camisetas y balones.',
      optA: {
        label: 'Presentar pitch comercial y equipar al plantel completo',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Cerraste el auspicio y la moral del camarín se disparó toda la temporada.',
      },
      optB: {
        label: 'Usar el caso en tu ramo de Marketing Deportivo',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Tu presentación fue nota máxima y llegaste despejado al torneo.',
      },
    },
    {
      id: 'ev-ico-2',
      tag: 'ING. COMERCIAL · FINANZAS',
      title: 'Certamen de Econometría y Finanzas Corporativas',
      description: 'Dos pruebas pesadas caen el jueves, apenas horas antes de un partido clave de Intercarreras.',
      optA: {
        label: 'Optimizar tu tiempo y rendir al límite en ambos frentes',
        hint: '+2 OVR · +0.2 GPA (75% éxito)',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, successChance: 0.75, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Retorno máximo de inversión: aprobaste finanzas y brillaste en cancha.',
        outcomeFail: 'El cansancio de las fórmulas se notó en la precisión del segundo tiempo.',
      },
      optB: {
        label: 'Asegurar las notas y aportar desde la estrategia',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Promedio intacto y aporte inteligente cuando entraste a definir.',
      },
    },
    {
      id: 'ev-ico-3',
      tag: 'ING. COMERCIAL · LIDERAZGO',
      title: 'Negociación de horarios de cancha con la facultad',
      description: 'Varios equipos pelean las horas de entrenamiento nocturno en el Estadio UFRO.',
      optA: {
        label: 'Liderar un acuerdo ganar-ganar con doble sesión táctica',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Conseguiste las mejores franjas horarias y el equipo afinó automatismos.',
      },
      optB: {
        label: 'Invertir ese bloque en entrenamiento individual de élite',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Tu salto técnico individual se notó de inmediato en los partidos.',
      },
    },
  ]),

  'Bachillerato en Ciencias Sociales': buildList([
    {
      id: 'ev-bcs-1',
      tag: 'BACHILLERATO CS. SOCIALES · DEBATE',
      title: 'Foro interdisciplinario y elección de destino',
      description: 'Debes mantener un promedio top para asegurar tu cupo a la carrera definitiva mientras juegas Intercarreras.',
      optA: {
        label: 'Equilibrar ensayos con entrenamientos cortos de alta calidad',
        hint: '+2 OVR · +0.35 GPA',
        ovrDelta: 2, gpaDelta: 0.35, statBonus: 1,
        outcomeSuccess: 'Tu ranking académico subió y tu lectura en cancha fue más madura que nunca.',
      },
      optB: {
        label: 'Blindar el promedio general esta semana',
        hint: '+1 OVR · +0.55 GPA',
        ovrDelta: 1, gpaDelta: 0.55, statBonus: 0,
        outcomeSuccess: 'Aseguraste el puntaje para tu carrera soñada sin perder la titularidad.',
      },
    },
    {
      id: 'ev-bcs-2',
      tag: 'BACHILLERATO CS. SOCIALES · IDENTIDAD',
      title: 'Integración de mechones de toda la FECSH',
      description: 'Tu equipo mezcla estudiantes de distintas áreas sociales y necesita cohesión antes de enfrentar rivales históricos.',
      optA: {
        label: 'Armar mística de camarín y asado de integración',
        hint: '+1 OVR · +1 OVR equipo · +2 stats',
        ovrDelta: 1, gpaDelta: 0.1, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo pasó de ser un grupo suelto a una familia difícil de vencer.',
      },
      optB: {
        label: 'Predicar con el ejemplo entrenando al máximo',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Tu entrega contagió a los nuevos y te ganaste la jineta.',
      },
    },
    {
      id: 'ev-bcs-3',
      tag: 'BACHILLERATO CS. SOCIALES · CRÓNICA',
      title: 'Seminario de Cultura Deportiva Universitaria',
      description: 'Expones sobre el impacto del Intercarreras UFRO en la vida estudiantil de Temuco.',
      optA: {
        label: 'Combinar entrevistas del camarín con análisis en terreno',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Tu exposición sacó aplausos y te volvió referente dentro y fuera de cancha.',
      },
      optB: {
        label: 'Enfocarte en demostrarlo en la fecha del fin de semana',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Escribiste tu propia crónica con una actuación memorable.',
      },
    },
  ]),

  'Pedagogía en Castellano y Comunicación': buildList([
    {
      id: 'ev-pcas-1',
      tag: 'PED. CASTELLANO · ORATORIA',
      title: 'Arenga inolvidable antes del clásico',
      description: 'El plantel está tenso antes de un duelo definitorio y todos te piden tomar la palabra en el camarín.',
      optA: {
        label: 'Dar una arenga épica digna de literatura chilena',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Salieron a la cancha encendidos y arrollaron desde el primer minuto.',
      },
      optB: {
        label: 'Hablar breve y dirigir con precisión dentro del juego',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Comunicación clara en cada cobertura y actuación redonda.',
      },
    },
    {
      id: 'ev-pcas-2',
      tag: 'PED. CASTELLANO · PRÁCTICA DOCENTE',
      title: 'Práctica en liceo de Temuco y semana de ensayos',
      description: 'Tienes planificación de clases en el liceo por la mañana y fecha nocturna de Intercarreras.',
      optA: {
        label: 'Cumplir impecable en el aula y correr a la cancha',
        hint: '+2 OVR · +0.25 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Tus estudiantes fueron a alentarte a la galería y les regalaste un triunfazo.',
      },
      optB: {
        label: 'Dosificar energía y pulir tu ensayo literario',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Nota sobresaliente y piernas listas para el cierre del semestre.',
      },
    },
    {
      id: 'ev-pcas-3',
      tag: 'PED. CASTELLANO · COMUNICACIÓN',
      title: 'Crónica estudiantil del campeonato',
      description: 'Redacta la columna deportiva del centro de alumnos mientras lideras a tu equipo en cancha.',
      optA: {
        label: 'Contar la historia del plantel y motivar a toda la carrera',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'La galería se llenó de banderas de Castellano gracias a tu crónica.',
      },
      optB: {
        label: 'Concentrarte en brillar con el balón',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Dejaste titulares memorables con tu rendimiento deportivo.',
      },
    },
  ]),

  'Pedagogía en Ciencias mención Biología, Química o Física': buildList([
    {
      id: 'ev-pcie-1',
      tag: 'PED. EN CIENCIAS · FÍSICA APLICADA',
      title: 'Trayectoria parabólica y efecto en el balón',
      description: 'Aplicas tus clases de mecánica y fluidos para perfeccionar remates, tiros libres y saques con efecto.',
      optA: {
        label: 'Practicar ángulos y efectos una hora extra tras laboratorio',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Tus lanzamientos tomaron una curva imposible para el rival.',
      },
      optB: {
        label: 'Transformarlo en actividad didáctica para tu práctica',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Evaluación docente sobresaliente y buena semana en cancha.',
      },
    },
    {
      id: 'ev-pcie-2',
      tag: 'PED. EN CIENCIAS · LABORATORIO',
      title: 'Triple informe de Biología, Química y Didáctica',
      description: 'La carga de laboratorios choca de frente con la fecha más dura del grupo.',
      optA: {
        label: 'Método científico: bloques cronometrados de estudio y cancha',
        hint: '+2 OVR · +0.25 GPA (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.78, altOvrDelta: 0, altGpaDelta: 0.1,
        outcomeSuccess: 'Precisión de laboratorio: aprobaste todo y resolviste el partido.',
        outcomeFail: 'Un informe se alargó más de la cuenta y llegaste justo al calentamiento.',
      },
      optB: {
        label: 'Asegurar los laboratorios y dosificar minutos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Sin rojos en laboratorio y sólido cuando entraste a cerrar el duelo.',
      },
    },
    {
      id: 'ev-pcie-3',
      tag: 'PED. EN CIENCIAS · FISIOLOGÍA',
      title: 'Taller de metabolismo energético con el plantel',
      description: 'Explicas a tus compañeros cómo administrar glucógeno y pausas de hidratación en torneos largos.',
      optA: {
        label: 'Aplicar el protocolo con todo el equipo',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo aguantó el ritmo hasta el último minuto sin desplomarse.',
      },
      optB: {
        label: 'Ajustar tu propia rutina de recuperación',
        hint: '+2 OVR · +1 stat',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1,
        outcomeSuccess: 'Te sentiste liviano y explosivo en toda la jornada.',
      },
    },
  ]),

  'Pedagogía en Educación Diferencial': buildList([
    {
      id: 'ev-pedif-1',
      tag: 'ED. DIFERENCIAL · COHESIÓN',
      title: 'Inclusión de novatos y clima de equipo',
      description: 'Varios jugadores de primer año están intimidados por el nivel de Primera y pierden confianza en los entrenamientos.',
      optA: {
        label: 'Acompañarlos con estrategias de refuerzo positivo',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'Los mechones se soltaron y elevaron el nivel colectivo de todo el plantel.',
      },
      optB: {
        label: 'Guiarlos en cancha tomando el protagonismo ofensivo',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Absorbiste la presión del partido y marcaste el camino del triunfo.',
      },
    },
    {
      id: 'ev-pedif-2',
      tag: 'ED. DIFERENCIAL · PRÁCTICA PIE',
      title: 'Evaluaciones psicopedagógicas en colegio',
      description: 'Tu semana en el Programa de Integración Escolar demanda informes detallados antes del fin de semana deportivo.',
      optA: {
        label: 'Adelantar informes y mantener el doble entrenamiento',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1, injuryChance: 0.1,
        outcomeSuccess: 'Vocación y disciplina intactas: cerraste una semana redonda.',
      },
      optB: {
        label: 'Priorizar tus informes PIE y entrar fresco en la segunda mitad',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Felicitación de tu tutora y entrada decisiva desde la banca.',
      },
    },
    {
      id: 'ev-pedif-3',
      tag: 'ED. DIFERENCIAL · DEPORTE ADAPTADO',
      title: 'Jornada de deporte inclusivo en Gimnasio UFRO',
      description: 'Te invitan a coordinar un encuentro comunitario junto a Deportes UFRO antes de la fecha oficial.',
      optA: {
        label: 'Liderar la jornada y sumar al plantel completo',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Energía increíble en el gimnasio: la comunidad entera respaldó a tu equipo.',
      },
      optB: {
        label: 'Participar en el bloque matinal y entrenar fuerte en la tarde',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Combinaste vocación social con un nivel altísimo en la fecha.',
      },
    },
  ]),

  'Pedagogía en Educación Física, Deportes y Recreación': buildList([
    {
      id: 'ev-efi-1',
      tag: 'ED. FÍSICA · GIMNASIO OLÍMPICO',
      title: 'Ramos prácticos intensivos y carga física',
      description: 'Entre atletismo, natación y fundamentos deportivos, tu semana parece una pretemporada profesional.',
      optA: {
        label: 'Convertir los ramos prácticos en potencia competitiva',
        hint: '+2 OVR · +3 stats · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 3, injuryChance: 0.12,
        outcomeSuccess: 'Volaste físicamente sobre el rival durante todo el partido.',
      },
      optB: {
        label: 'Aplicar teoría del entrenamiento para dosificar cargas',
        hint: '+2 OVR · +0.35 GPA',
        ovrDelta: 2, gpaDelta: 0.35, statBonus: 1,
        outcomeSuccess: 'Llegaste en tu peak justo para el duelo decisivo, sin desgaste.',
      },
    },
    {
      id: 'ev-efi-2',
      tag: 'ED. FÍSICA · PREPARACIÓN FÍSICA',
      title: 'El DT te pide diseñar el calentamiento oficial',
      description: 'Tu conocimiento en fisiología del ejercicio es clave para que el equipo salga enchufado desde el minuto 1.',
      optA: {
        label: 'Armar activación neuromuscular pro para todo el plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'En los primeros diez minutos pasaron por encima al rival en intensidad.',
      },
      optB: {
        label: 'Sumar sesión específica de velocidad punta para ti',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Ganaste cada pique largo y desequilibraste por completo la banda.',
      },
    },
    {
      id: 'ev-efi-3',
      tag: 'ED. FÍSICA · CLÁSICO DE CARRERA',
      title: 'Presión de defender el prestigio deportivo de EFI',
      description: 'Todos en el campus esperan que Educación Física domine cada disciplina en Intercarreras.',
      optA: {
        label: 'Asumir el favoritismo y salir a mandar desde el arranque',
        hint: '+2 OVR · +3 stats (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 3, successChance: 0.78, altOvrDelta: 0, altGpaDelta: 0,
        outcomeSuccess: 'Impusieron respeto en cada balón dividido y justificaron la fama.',
        outcomeFail: 'El rival se encerró atrás y costó abrir el marcador bajo tanta presión.',
      },
      optB: {
        label: 'Jugar con disciplina táctica y paciencia',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Madurez total: desarmaron el cerrojo rival con juego asociado.',
      },
    },
  ]),

  'Pedagogía en Historia, Geografía y Educación Cívica': buildList([
    {
      id: 'ev-phis-1',
      tag: 'PED. HISTORIA · ARCHIVO',
      title: 'Investigación de archivo y memoria de Intercarreras',
      description: 'Descubres anécdotas de las grandes hazañas históricas de tu carrera en el campeonato UFRO.',
      optA: {
        label: 'Compartir la historia en el camarín para encender la mística',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El plantel entendió el peso de la camiseta y jugó un partido memorable.',
      },
      optB: {
        label: 'Escribir un ensayo sobresaliente y mantener tu rutina',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Excelente calificación en Historia Contemporánea y mente clara en cancha.',
      },
    },
    {
      id: 'ev-phis-2',
      tag: 'PED. HISTORIA · TERRENO GEOGRAFÍA',
      title: 'Salida a terreno por la cuenca del Cautín',
      description: 'Una larga jornada de cartografía y clima regional te deja con el tiempo justo antes de la fecha.',
      optA: {
        label: 'Leer el viento y la cancha mejor que nadie',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'El viento sur jugó a tu favor en cada pelota parada.',
      },
      optB: {
        label: 'Completar el informe cartográfico y dosificar el físico',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 0,
        outcomeSuccess: 'Trabajo impecable y energía guardada para el segundo tiempo.',
      },
    },
    {
      id: 'ev-phis-3',
      tag: 'PED. HISTORIA · FORMACIÓN CIUDADANA',
      title: 'Asamblea estudiantil y coordinación del plantel',
      description: 'Una semana movida en la facultad exige diálogo para que nadie falte a los partidos ni a clases.',
      optA: {
        label: 'Articular acuerdos y unir a toda la barra de Historia',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Consenso total y una hinchada ruidosa empujando al equipo.',
      },
      optB: {
        label: 'Mantener foco académico y entrenamientos individuales',
        hint: '+1 OVR · +0.35 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.35, statBonus: 1,
        outcomeSuccess: 'No perdiste ritmo ni promedio en medio de una semana agitada.',
      },
    },
  ]),

  'Pedagogía en Inglés': buildList([
    {
      id: 'ev-ping-1',
      tag: 'PED. INGLÉS · FONÉTICA',
      title: 'Laboratorio de fonética y análisis táctico internacional',
      description: 'Estudias clínicas de entrenadores de Premier League, NBA o VNL sin subtítulos para tu ramo de idioma.',
      optA: {
        label: 'Llevar las jugadas estudiadas directo al entrenamiento',
        hint: '+2 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Una jugada de pizarra sacada de tu videoanálisis definió el partido.',
      },
      optB: {
        label: 'Pulir tu examen oral C1 y mantener ritmo constante',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Pronunciación impecable y desempeño parejo en cancha.',
      },
    },
    {
      id: 'ev-ping-2',
      tag: 'PED. INGLÉS · INTERCAMBIO UFRO',
      title: 'Estudiantes extranjeros se suman al entrenamiento',
      description: 'Dos deportistas de intercambio en la UFRO quieren entrenar con tu plantel y tú eres el puente comunicacional.',
      optA: {
        label: 'Integrarlos al ritmo del equipo y aprender sus trucos',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Sumaste variantes técnicas nuevas y subiste tu nivel de inmediato.',
      },
      optB: {
        label: 'Usar la experiencia para tu taller de interculturalidad',
        hint: '+1 OVR · +0.4 GPA · +1 OVR equipo',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 0, teamOvrBoost: 1,
        outcomeSuccess: 'Buena nota y camarín más unido con un estilo distinto.',
      },
    },
    {
      id: 'ev-ping-3',
      tag: 'PED. INGLÉS · PRÁCTICA ESCOLAR',
      title: 'Semana de observaciones en colegios de Temuco',
      description: 'Horarios partidos entre el colegio y el campus reducen tus horas de descanso.',
      optA: {
        label: 'Entrenar técnica corta pero intensa al final del día',
        hint: '+2 OVR · +1 stat · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1, injuryChance: 0.1,
        outcomeSuccess: 'Calidad por sobre cantidad: entraste afilado a la fecha.',
      },
      optB: {
        label: 'Planificar clases con tiempo y dormir ocho horas',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Cero desgaste y mente fresca para tomar buenas decisiones.',
      },
    },
  ]),

  'Pedagogía en Matemática': buildList([
    {
      id: 'ev-pmat-1',
      tag: 'PED. MATEMÁTICA · GEOMETRÍA',
      title: 'Ángulos imposibles y lectura de espacios',
      description: 'Tu ojo geométrico para líneas de pase y rebotes sorprende hasta al cuerpo técnico.',
      optA: {
        label: 'Ejecutar pases filtrados y tiros de precisión quirúrgica',
        hint: '+2 OVR · +3 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 3,
        outcomeSuccess: 'Encontraste ángulos que nadie más veía en toda la cancha.',
      },
      optB: {
        label: 'Enseñar triángulos de apoyo al plantel en la pizarra',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo movió el balón con precisión matemática y dominó la posesión.',
      },
    },
    {
      id: 'ev-pmat-2',
      tag: 'PED. MATEMÁTICA · ÁLGEBRA',
      title: 'Prueba de Álgebra Lineal antes de fecha doble',
      description: 'Matrices y demostraciones te quitan horas de entrenamiento la semana previa a un rival directo.',
      optA: {
        label: 'Resolver la guía entera y no faltar a la práctica',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Demostración perfecta en la sala y victoria clave en el estadio.',
        outcomeFail: 'El cansancio mental te restó reflejos en un par de jugadas.',
      },
      optB: {
        label: 'Asegurar el certamen y guardar energías para el cierre',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Aprobaste con holgura y rendiste sólido cuando entraste.',
      },
    },
    {
      id: 'ev-pmat-3',
      tag: 'PED. MATEMÁTICA · PROBABILIDAD',
      title: 'Cálculo de escenarios de clasificación',
      description: 'La tabla está apretada y nadie entiende qué resultado sirve para pasar a playoffs.',
      optA: {
        label: 'Calcular las probabilidades exactas y definir estrategia',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Supieron exactamente cuándo atacar y cuándo cuidar la diferencia.',
      },
      optB: {
        label: 'Simplificar la ecuación: salir a ganar sin especular',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Sin calculadora necesaria: triunfo contundente en cancha.',
      },
    },
  ]),

  'Periodismo': buildList([
    {
      id: 'ev-per-1',
      tag: 'PERIODISMO · DEPORTES UFRO',
      title: 'Cobertura audiovisual de la fecha estelar',
      description: 'Tus compañeros de Periodismo están cubriendo el torneo con cámaras y micrófonos a borde de cancha.',
      optA: {
        label: 'Crecerte bajo los focos y regalar jugadas de compacto',
        hint: '+2 OVR · +3 stats (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 3, successChance: 0.78, altOvrDelta: 0, altGpaDelta: 0,
        outcomeSuccess: 'Saliste en la portada de la semana con la mejor jugada del torneo.',
        outcomeFail: 'Buscaste demasiado el lujo frente a las cámaras y perdiste simpleza.',
      },
      optB: {
        label: 'Aportar producción al cierre y jugar con foco total',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Excelente reportaje y un partido muy sólido sin distracciones.',
      },
    },
    {
      id: 'ev-per-2',
      tag: 'PERIODISMO · EDICIÓN',
      title: 'Cierre de edición y entrega de reportaje',
      description: 'Tienes que editar un documental universitario la misma noche del entrenamiento táctico.',
      optA: {
        label: 'Exportar el video a tiempo y llegar a la segunda mitad de práctica',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1, injuryChance: 0.1,
        outcomeSuccess: 'Entrega en plazo y chispa intacta para la fecha del sábado.',
      },
      optB: {
        label: 'Cerrar una pieza periodística impecable y descansar',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Tu nota fue destacada en el taller y llegaste con piernas frescas.',
      },
    },
    {
      id: 'ev-per-3',
      tag: 'PERIODISMO · PRENSA',
      title: 'Manejo de presión mediática en el campus',
      description: 'Un rumor en redes estudiantiles enciende la previa contra uno de los favoritos del grupo.',
      optA: {
        label: 'Usar tu oficio comunicacional para calmar al camarín',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Quitaste presión a tus compañeros y jugaron sueltos todo el duelo.',
      },
      optB: {
        label: 'Responder en cancha con una actuación estelar',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Tu rendimiento cerró cualquier debate en el campus.',
      },
    },
  ]),

  'Psicología': buildList([
    {
      id: 'ev-psi-1',
      tag: 'PSICOLOGÍA · FORTALEZA MENTAL',
      title: 'Manejo de ansiedad en definiciones cerradas',
      description: 'El equipo viene fallando en los últimos cinco minutos por nerviosismo y te piden liderar una sesión mental.',
      optA: {
        label: 'Aplicar visualización y respiración con todo el plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo mostró nervios de acero en el cierre y ganó un partido durísimo.',
      },
      optB: {
        label: 'Entrenar tu propio enfoque competitivo al límite',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Mente imperturbable: resolviste cada jugada bajo presión.',
      },
    },
    {
      id: 'ev-psi-2',
      tag: 'PSICOLOGÍA · EVALUACIÓN CLÍNICA',
      title: 'Semana de entrevistas y pruebas proyectivas',
      description: 'Muchas horas de práctica supervisada coinciden con un partido de alta exigencia física.',
      optA: {
        label: 'Leer el lenguaje corporal del rival en cancha',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Anticipaste hacia dónde amagaba tu marca en casi cada duelo.',
      },
      optB: {
        label: 'Cerrar los informes clínicos y cuidar tu descanso',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Equilibrio mental y académico que sostuvo tu campaña.',
      },
    },
    {
      id: 'ev-psi-3',
      tag: 'PSICOLOGÍA · DINÁMICA GRUPAL',
      title: 'Conflicto interno en el camarín',
      description: 'Dos referentes del plantel chocaron tras una derrota y el ambiente amenaza con romperse.',
      optA: {
        label: 'Mediar con empatía y reconstruir acuerdos de equipo',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Volvió la unidad al camarín y el equipo encadenó una gran racha.',
      },
      optB: {
        label: 'Proponer objetivos deportivos claros y unirlos entrenando',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'El trabajo en cancha zanjó las diferencias y subió el nivel.',
      },
    },
  ]),

  'Sociología': buildList([
    {
      id: 'ev-soc-1',
      tag: 'SOCIOLOGÍA · COMUNIDAD',
      title: 'Encuesta estudiantil sobre el deporte en la UFRO',
      description: 'Tu estudio de campo te conecta con dirigentes, barras y deportistas de todo el campus.',
      optA: {
        label: 'Movilizar a toda tu generación para llenar la galería',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El aliento en las gradas empujó al plantel en los momentos críticos.',
      },
      optB: {
        label: 'Procesar los datos con excelencia y entrenar enfocado',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Informe sobresaliente y regularidad absoluta en cancha.',
      },
    },
    {
      id: 'ev-soc-2',
      tag: 'SOCIOLOGÍA · METODOLOGÍA',
      title: 'Análisis cualitativo y semana de controles',
      description: 'Te toca transcribir entrevistas largas justo antes de un cruce directo de grupo.',
      optA: {
        label: 'Terminar la codificación en grupo y correr al entreno',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Cumpliste en ambos frentes y llegaste enchufado al partido.',
      },
      optB: {
        label: 'Priorizar el trabajo de metodología y dosificar',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Subiste tu promedio y aportaste serenidad en el segundo tiempo.',
      },
    },
    {
      id: 'ev-soc-3',
      tag: 'SOCIOLOGÍA · LIDERAZGO COLECTIVO',
      title: 'Reestructuración de roles en el equipo',
      description: 'El plantel depende demasiado de individualidades y necesita un juego más solidario.',
      optA: {
        label: 'Impulsar un pacto táctico donde todos defiendan y ataquen',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'La solidaridad colectiva sorprendió a los rivales favoritos.',
      },
      optB: {
        label: 'Asumir el rol de conector entre líneas',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Hiciste jugar mejor a todos y sumaste números notables.',
      },
    },
  ]),

  'Trabajo Social': buildList([
    {
      id: 'ev-tsoc-1',
      tag: 'TRABAJO SOCIAL · TERRITORIO',
      title: 'Práctica comunitaria en barrios de Temuco',
      description: 'Tu jornada en terreno exige empatía y energía antes de regresar al Campus Andrés Bello a competir.',
      optA: {
        label: 'Transformar esa energía en entrega total en cancha',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Jugaste con el corazón y contagiaste garra a todo tu equipo.',
      },
      optB: {
        label: 'Ordenar tus informes territoriales y cuidar el físico',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Evaluación destacada en práctica y piernas frescas en la fecha.',
      },
    },
    {
      id: 'ev-tsoc-2',
      tag: 'TRABAJO SOCIAL · RED DE APOYO',
      title: 'Compañero del plantel atraviesa un semestre difícil',
      description: 'Un titular clave está por abandonar el equipo por problemas de horarios y carga académica.',
      optA: {
        label: 'Armar una red de apoyo y gestionar becas/tutorías',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Tu compañero siguió en el plantel y juntos levantaron el nivel del equipo.',
      },
      optB: {
        label: 'Asumir minutos extra mientras se ordena',
        hint: '+2 OVR · +2 stats · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Sostuviste al equipo con una actuación solidaria y contundente.',
      },
    },
    {
      id: 'ev-tsoc-3',
      tag: 'TRABAJO SOCIAL · GESTIÓN',
      title: 'Campaña solidaria en jornada de Intercarreras',
      description: 'Organizas una colecta deportiva estudiantil durante el campeonato universitario.',
      optA: {
        label: 'Involucrar a toda la facultad y reforzar el sentido de pertenencia',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Gran convocatoria y un respaldo enorme desde las gradas.',
      },
      optB: {
        label: 'Coordinar en equipo y enfocarte en tu duelo clave',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Aportaste dentro y fuera de la cancha sin bajar tu nivel.',
      },
    },
  ]),

  'Bioquímica': buildList([
    {
      id: 'ev-bioq-1',
      tag: 'BIOQUÍMICA · LABORATORIO',
      title: 'Maratón de pipeteo y espectrofotometría',
      description: 'Seis horas seguidas en laboratorio de Bioquímica antes de un entrenamiento exigente.',
      optA: {
        label: 'Aplicar precisión de laboratorio a tu toque y definición',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Ejecución milimétrica en cada intervención decisiva.',
      },
      optB: {
        label: 'Cerrar el protocolo sin errores y descansar bien',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Resultados impecables en el lab y cero fatiga en cancha.',
      },
    },
    {
      id: 'ev-bioq-2',
      tag: 'BIOQUÍMICA · METABOLISMO',
      title: 'Certamen de Enzimología y Bioenergética',
      description: 'Uno de los ramos filtro de la facultad cae justo en la semana decisiva del grupo.',
      optA: {
        label: 'Estudiar rutas metabólicas de día y entrenar de noche',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Dominaste el ciclo de Krebs y también el mediocampo de la cancha.',
        outcomeFail: 'El trasnoche de fórmulas te restó explosividad en los últimos minutos.',
      },
      optB: {
        label: 'Blindar el ramo filtro y jugar con inteligencia táctica',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Aprobaste el ramo más temido y cuidaste tu rendimiento.',
      },
    },
    {
      id: 'ev-bioq-3',
      tag: 'BIOQUÍMICA · RECUPERACIÓN',
      title: 'Estrategia de electrolitos y recuperación muscular',
      description: 'Diseñas una pauta de reposición mineral para partidos consecutivos bajo lluvia o calor.',
      optA: {
        label: 'Implementarla con todo el plantel antes de playoffs',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Tu equipo terminó corriendo a tope cuando el rival ya no daba más.',
      },
      optB: {
        label: 'Probarla en tu preparación individual de élite',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Recuperación récord y números brillantes toda la temporada.',
      },
    },
  ]),

  'Ingeniería Civil (Plan Común)': buildList([
    {
      id: 'ev-icpc-1',
      tag: 'ING. PLAN COMÚN · CÁLCULO Y FÍSICA',
      title: 'Semana asesina de Cálculo II y Física Mecánica',
      description: 'Dos controles masivos del Plan Común ponen a prueba a toda la generación mechona.',
      optA: {
        label: 'Grupo de estudio intenso y no soltar la titularidad',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.2,
        outcomeSuccess: 'Superaste los ramos filtro con nota azul y brillaste el sábado.',
        outcomeFail: 'Las derivadas te dejaron sin piernas en la segunda mitad.',
      },
      optB: {
        label: 'Asegurar el Plan Común y entrar como revulsivo',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Promedio sólido para elegir especialidad y aporte fresco en cancha.',
      },
    },
    {
      id: 'ev-icpc-2',
      tag: 'ING. PLAN COMÚN · FICA',
      title: 'Desafío de proyectos de ingeniería en primer ciclo',
      description: 'Debes construir un prototipo con tu cuadrilla de taller la misma semana de un duelo clave.',
      optA: {
        label: 'Coordinar el taller con compañeros del equipo',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El prototipo funcionó a la primera y la química se trasladó a la cancha.',
      },
      optB: {
        label: 'Terminar tu parte temprano y entrenar definición extra',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Eficiencia pura: nota alta y gran actuación individual.',
      },
    },
    {
      id: 'ev-icpc-3',
      tag: 'ING. PLAN COMÚN · ESPECIALIDAD',
      title: 'Feria de especialidades de la FICA',
      description: 'Los clubes grandes de Ingeniería te observan tanto por tu talento deportivo como por tu futuro en la facultad.',
      optA: {
        label: 'Mostrarte con personalidad en el duelo ante un equipo de 1ª',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Llamaste la atención de toda la FICA con un partidazo.',
      },
      optB: {
        label: 'Conversar con egresados y ordenar tu malla académica',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Plan de carrera clarísimo y rendimiento muy parejo.',
      },
    },
  ]),

  'Ingeniería Civil Ambiental': buildList([
    {
      id: 'ev-icamb-1',
      tag: 'ING. AMBIENTAL · CALIDAD DEL AIRE',
      title: 'Episodio crítico de humo invernal en Temuco',
      description: 'Tus mediciones ambientales advierten mala calidad del aire justo antes de la fecha nocturna.',
      optA: {
        label: 'Gestionar cambio a horario ventilado o gimnasio techado',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Cuidaste la salud del plantel y jugaron en condiciones óptimas.',
      },
      optB: {
        label: 'Hacer preparación indoor de alta intensidad',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Llegaste con mejor capacidad respiratoria que tus rivales.',
      },
    },
    {
      id: 'ev-icamb-2',
      tag: 'ING. AMBIENTAL · HIDROLOGÍA',
      title: 'Muestreo de aguas y balance hídrico en terreno',
      description: 'Una salida técnica bajo lluvia en La Araucanía pone a prueba tu resistencia antes de competir.',
      optA: {
        label: 'Completar el muestreo y aprovechar el temple en cancha',
        hint: '+2 OVR · +2 stats · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'El frío y la lluvia no te afectaron: dominaste el partido.',
      },
      optB: {
        label: 'Priorizar el informe hidrológico y recuperar energía',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Informe impecable y piernas enteras para la definición.',
      },
    },
    {
      id: 'ev-icamb-3',
      tag: 'ING. AMBIENTAL · GESTIÓN',
      title: 'Proyecto de huella de carbono cero para el club',
      description: 'Diseñas un plan de traslados compartidos y botellas reutilizables para tu plantel.',
      optA: {
        label: 'Sumar a todo el equipo y unir al grupo en cada viaje',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El camarín se volvió ejemplo en la UFRO y ganó cohesión.',
      },
      optB: {
        label: 'Presentarlo como proyecto semestral y entrenar enfocado',
        hint: '+2 OVR · +0.3 GPA',
        ovrDelta: 2, gpaDelta: 0.3, statBonus: 1,
        outcomeSuccess: 'Nota máxima y una gran semana deportiva.',
      },
    },
  ]),

  'Ingeniería Civil Eléctrica': buildList([
    {
      id: 'ev-icel-1',
      tag: 'ING. ELÉCTRICA · ALTA TENSIÓN',
      title: 'Laboratorio de Circuitos y Máquinas Eléctricas',
      description: 'Un montaje de laboratorio se extiende hasta tarde justo el día del entrenamiento principal.',
      optA: {
        label: 'Resolver el circuito rápido y llegar a jugar con chispa',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Puro voltaje en cancha: aceleración y precisión letal.',
      },
      optB: {
        label: 'Verificar cada medición sin apuro y cuidar tus notas',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Laboratorio perfecto y mente despejada para el fin de semana.',
      },
    },
    {
      id: 'ev-icel-2',
      tag: 'ING. ELÉCTRICA · SISTEMAS DE POTENCIA',
      title: 'Certamen de Electromagnetismo en plena liguilla',
      description: 'Las ecuaciones de Maxwell te exigen al máximo la misma semana de un duelo directo.',
      optA: {
        label: 'Doble turno: Maxwell en la mañana, cancha en la tarde',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Aprobaste Electromagnetismo y electrizaste el estadio con tu juego.',
        outcomeFail: 'Una integral de superficie te desveló y entraste un segundo tarde.',
      },
      optB: {
        label: 'Blindar el certamen y jugar un partido táctico ordenado',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Sin sustos en la nota y muy eficiente en cada pelota.',
      },
    },
    {
      id: 'ev-icel-3',
      tag: 'ING. ELÉCTRICA · ENERGÍA',
      title: 'Corte de focos en la cancha de entrenamiento',
      description: 'Falla un tablero auxiliar en la práctica vespertina y amenaza con suspender la última sesión táctica.',
      optA: {
        label: 'Diagnosticar el fallo con el encargado y salvar la práctica',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Volvieron los focos, afinaron las pelotas paradas y ganaron el fin de semana.',
      },
      optB: {
        label: 'Hacer sesión física en el gimnasio mientras se repara',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Aprovechaste cada minuto y llegaste potentísimo al duelo.',
      },
    },
  ]),

  'Ingeniería Civil Electrónica': buildList([
    {
      id: 'ev-iceln-1',
      tag: 'ING. ELECTRÓNICA · SENSORES',
      title: 'Prototipo de sensores de velocidad y salto',
      description: 'Armas un microcontrolador en tu ramo de sistemas embebidos para medir tiempos de reacción del equipo.',
      optA: {
        label: 'Calibrarlo con todo el plantel en el entrenamiento',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Los datos corrigieron arranques lentos y el proyecto sacó un 7,0.',
      },
      optB: {
        label: 'Usarlo para pulir tu propia explosividad',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Bajaste tus tiempos de reacción y sorprendiste en cada balón dividido.',
      },
    },
    {
      id: 'ev-iceln-2',
      tag: 'ING. ELECTRÓNICA · PCB',
      title: 'Entrega de placa electrónica que falla a última hora',
      description: 'Un corto en tu circuito impreso te obliga a soldar de noche antes del día de partido.',
      optA: {
        label: 'Reparar la placa y jugar igual de titular',
        hint: '+2 OVR · +0.2 GPA · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.12,
        outcomeSuccess: 'La placa encendió perfecta y tu adrenalina te llevó a un partidazo.',
      },
      optB: {
        label: 'Depurar con calma y dosificar tu participación',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Entrega impecable y cero desgaste innecesario.',
      },
    },
    {
      id: 'ev-iceln-3',
      tag: 'ING. ELECTRÓNICA · SEÑALES',
      title: 'Procesamiento de señales y lectura de ritmo',
      description: 'Filtras el ruido del partido con la misma claridad que un filtro pasa-bajos en laboratorio.',
      optA: {
        label: 'Tomar la batuta táctica cuando el partido se desordena',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Manejaste los tiempos del duelo como un reloj suizo.',
      },
      optB: {
        label: 'Preparar el certamen de Señales y Sistemas al detalle',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Nota alta y aporte limpio en los minutos decisivos.',
      },
    },
  ]),

  'Ingeniería Civil en Biotecnología': buildList([
    {
      id: 'ev-icbio-1',
      tag: 'ING. CIVIL BIOTECNOLOGÍA · BIORREACTOR',
      title: 'Operación de biorreactor en planta piloto UFRO',
      description: 'El proceso de escalamiento exige controles cada cuatro horas justo la semana del clásico.',
      optA: {
        label: 'Coordinar turnos y llegar puntual al entrenamiento',
        hint: '+2 OVR · +0.25 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'El lote rindió al máximo y en cancha fuiste imparable.',
      },
      optB: {
        label: 'Asegurar el informe de planta piloto y regular minutos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Excelente calificación técnica y piernas intactas.',
      },
    },
    {
      id: 'ev-icbio-2',
      tag: 'ING. CIVIL BIOTECNOLOGÍA · PROCESOS',
      title: 'Certamen de Fenómenos de Transporte',
      description: 'Balances de masa y energía se cruzan con una fecha decisiva del campeonato.',
      optA: {
        label: 'Planificar estudio intensivo y entrenar doble sesión',
        hint: '+2 OVR · +0.2 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Aprobaste el ramo duro y cerraste el partido con autoridad.',
        outcomeFail: 'El cansancio del certamen te quitó finura en la última jugada.',
      },
      optB: {
        label: 'Priorizar el examen y aportar solvencia táctica',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Promedio arriba y rendimiento ordenado sin riesgos.',
      },
    },
    {
      id: 'ev-icbio-3',
      tag: 'ING. CIVIL BIOTECNOLOGÍA · INNOVACIÓN',
      title: 'Suplemento natural de recuperación de la facultad',
      description: 'Tu equipo de taller crea un batido antioxidante con berries de La Araucanía.',
      optA: {
        label: 'Compartirlo con el plantel en la concentración',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Todo el equipo recuperó energía récord entre partidos.',
      },
      optB: {
        label: 'Presentarlo en competencia de innovación FICA',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Premio de innovación y semana redonda en Intercarreras.',
      },
    },
  ]),

  'Ingeniería Civil Física': buildList([
    {
      id: 'ev-icfis-1',
      tag: 'ING. FÍSICA · ÓPTICA Y MECÁNICA',
      title: 'Simulación de trayectorias y rebotes en laboratorio',
      description: 'Analizas la aerodinámica del balón y los ángulos de tiro para tu proyecto de Mecánica Clásica.',
      optA: {
        label: 'Llevar la simulación directo a tu rutina de remates',
        hint: '+2 OVR · +3 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 3,
        outcomeSuccess: 'Cada remate llevó efecto y potencia milimétrica al ángulo.',
      },
      optB: {
        label: 'Entregar un informe brillante y entrenar técnica base',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Nota máxima en Física y ejecución limpia en el partido.',
      },
    },
    {
      id: 'ev-icfis-2',
      tag: 'ING. FÍSICA · CUÁNTICA',
      title: 'Control de Física Moderna en semana clave',
      description: 'Uno de los controles más abstractos de la UFRO coincide con el partido más esperado del semestre.',
      optA: {
        label: 'Estudiar con disciplina absoluta y jugar los 90',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Resolviste el control y luego pareciste estar en dos lugares a la vez en cancha.',
        outcomeFail: 'La exigencia mental del control se notó en la chispa final.',
      },
      optB: {
        label: 'Blindar la nota y administrar tu esfuerzo en cancha',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 0,
        outcomeSuccess: 'Promedio excelente y aporte inteligente cuando más se necesitó.',
      },
    },
    {
      id: 'ev-icfis-3',
      tag: 'ING. FÍSICA · INSTRUMENTACIÓN',
      title: 'Medición láser de velocidad con el cuerpo técnico',
      description: 'Configuras un sistema de cronometraje preciso para evaluar los piques del equipo.',
      optA: {
        label: 'Optimizar los puestos y roles del plantel con datos',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo ganó velocidad por las bandas gracias a tus mediciones.',
      },
      optB: {
        label: 'Enfocarte en batir tu propia marca personal',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Rompiste tu récord de velocidad y dejaste atrás a cada defensor.',
      },
    },
  ]),

  'Ingeniería Civil Industrial': buildList([
    {
      id: 'ev-icind-1',
      tag: 'ING. INDUSTRIAL · OPTIMIZACIÓN',
      title: 'Investigación de Operaciones aplicada al torneo',
      description: 'Tu ramo de modelos de optimización te inspira a planificar rotaciones y cargas físicas del plantel.',
      optA: {
        label: 'Diseñar el modelo de rotaciones junto al DT',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El plantel llegó sin lesiones al tramo final y tu modelo sacó nota máxima.',
      },
      optB: {
        label: 'Optimizar tu propio calendario estudio-entrenamiento',
        hint: '+2 OVR · +0.25 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 1,
        outcomeSuccess: 'Máxima eficiencia personal: subiste promedio y nivel competitivo.',
      },
    },
    {
      id: 'ev-icind-2',
      tag: 'ING. INDUSTRIAL · GESTIÓN',
      title: 'Semana de proyectos de Gestión de Operaciones',
      description: 'Exposición grupal ante comisión justo antes del clásico de la facultad.',
      optA: {
        label: 'Liderar la exposición y correr directo al estadio',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Defensa impecable frente a los profes y actuación estelar en cancha.',
      },
      optB: {
        label: 'Cerrar el proyecto con holgura y dosificar minutos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Aprobaste con distinción y entraste lúcido a definir el duelo.',
      },
    },
    {
      id: 'ev-icind-3',
      tag: 'ING. INDUSTRIAL · PROCESOS',
      title: 'Cuello de botella táctico en el equipo',
      description: 'El equipo genera muchas jugadas pero falla en la transición defensiva cada vez que pierde el balón.',
      optA: {
        label: 'Proponer una pizarra lean sin pérdidas innecesarias',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Eliminaron los contragolpes rivales y ganaron solidez inmediata.',
      },
      optB: {
        label: 'Tomar el rol clave en la salida limpia',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Fuiste el motor del equipo con pases claros y cero pérdidas.',
      },
    },
  ]),

  'Ingeniería Civil Informática': buildList([
    {
      id: 'ev-icinf-1',
      tag: 'ING. INFORMÁTICA · HACKATHON',
      title: 'Hackathon UFRO y deploy nocturno antes de jugar',
      description: 'Tu equipo de desarrollo tiene entrega de sistema a las 08:00 y partido decisivo esa misma tarde.',
      optA: {
        label: 'Automatizar tests temprano, dormir bien y romperla',
        hint: '+2 OVR · +0.25 GPA · +2 stats',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2,
        outcomeSuccess: 'Cero bugs en producción y actuación descomunal en la cancha.',
      },
      optB: {
        label: 'Quedarte debuggeando hasta el alba y jugar igual',
        hint: '+2 OVR · +0.35 GPA · 18% fatiga',
        ovrDelta: 2, gpaDelta: 0.35, statBonus: 1, injuryChance: 0.18,
        outcomeSuccess: 'Ganaron la hackathon y sacaste fuerzas de flaqueza para ganar el partido.',
      },
    },
    {
      id: 'ev-icinf-2',
      tag: 'ING. INFORMÁTICA · DATA ANALYTICS',
      title: 'Script de scouting para el Intercarreras UFRO',
      description: 'Programas un dashboard con tendencias de goles, tiros y rachas de tus próximos rivales.',
      optA: {
        label: 'Presentar el dashboard en el camarín antes del clásico',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Leíste el patrón del rival al 100% y el plantel jugó de memoria.',
      },
      optB: {
        label: 'Entrenar un modelo predictivo para tu ramo de IA',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Nota máxima en ciencia de datos y gran lectura de juego.',
      },
    },
    {
      id: 'ev-icinf-3',
      tag: 'ING. INFORMÁTICA · ARQUITECTURA',
      title: 'Entrega de Proyecto de Software y prueba de Redes',
      description: 'Semana crítica en los laboratorios de computación justo cuando se define la tabla.',
      optA: {
        label: 'Sprints cortos de código + entrenamiento explosivo',
        hint: '+2 OVR · +0.2 GPA (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, successChance: 0.78, altOvrDelta: 0, altGpaDelta: -0.1,
        outcomeSuccess: 'Metodología ágil perfecta: sprint aprobado y victoria en cancha.',
        outcomeFail: 'Un merge conflict de última hora te dejó sin piernas en el cierre.',
      },
      optB: {
        label: 'Asegurar el repositorio y dosificar carga física',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Código limpio y presencia serena en los minutos decisivos.',
      },
    },
  ]),

  'Ingeniería Civil Matemática': buildList([
    {
      id: 'ev-icmat-1',
      tag: 'ING. MATEMÁTICA · ANÁLISIS',
      title: 'Certamen de Ecuaciones Diferenciales Parciales',
      description: 'Una prueba legendaria por su dificultad cae el viernes previo a la jornada clave.',
      optA: {
        label: 'Dominar la demostración y mantener tu rutina física',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Mente afilada: aprobaste el examen y anticipaste cada jugada rival.',
        outcomeFail: 'El desgaste intelectual te cobró un par de imprecisiones.',
      },
      optB: {
        label: 'Concentrarte en el certamen y jugar un partido cerebral',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Nota sobresaliente y decisiones limpias sin forzar el cuerpo.',
      },
    },
    {
      id: 'ev-icmat-2',
      tag: 'ING. MATEMÁTICA · ESTADÍSTICA',
      title: 'Modelo estocástico de jugadas a balón parado',
      description: 'Calculas las zonas de mayor probabilidad de conversión del rival en córners, triples o saques.',
      optA: {
        label: 'Compartir las zonas críticas con todo el plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Anularon las armas del rival con una precisión asombrosa.',
      },
      optB: {
        label: 'Aplicar la ventaja en tus duelos individuales',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Elegiste siempre la opción de mayor valor esperado y marcaste diferencias.',
      },
    },
    {
      id: 'ev-icmat-3',
      tag: 'ING. MATEMÁTICA · MODELAMIENTO',
      title: 'Congreso de Matemática Aplicada en la UFRO',
      description: 'Te ofrecen ser ayudante y participar en el congreso durante el mes más exigente del torneo.',
      optA: {
        label: 'Aceptar la ayudantía y entrenar al alba',
        hint: '+2 OVR · +0.35 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.35, statBonus: 1, injuryChance: 0.1,
        outcomeSuccess: 'Prestigio académico y piernas listas para competir arriba.',
      },
      optB: {
        label: 'Priorizar el campeonato y tomar la ayudantía el próximo semestre',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.0, statBonus: 2,
        outcomeSuccess: 'Foco total en cancha que se tradujo en una campaña espectacular.',
      },
    },
  ]),

  'Ingeniería Civil Mecánica': buildList([
    {
      id: 'ev-icmec-1',
      tag: 'ING. MECÁNICA · TALLER',
      title: 'Jornada pesada en Taller de Manufactura y CAD',
      description: 'Entre torno, soldadura y planos 3D, tus brazos y espalda sienten el esfuerzo antes del partido.',
      optA: {
        label: 'Usar esa fuerza bruta en los choques cuerpo a cuerpo',
        hint: '+2 OVR · +2 stats · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2, injuryChance: 0.12,
        outcomeSuccess: 'Nadie pudo moverte de tu posición: pura potencia mecánica.',
      },
      optB: {
        label: 'Elongar bien tras el taller y terminar tus planos CAD',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Planos perfectos y músculos sueltos para el fin de semana.',
      },
    },
    {
      id: 'ev-icmec-2',
      tag: 'ING. MECÁNICA · TERMODINÁMICA',
      title: 'Certamen de Termodinámica y Mecánica de Fluidos',
      description: 'Dos ramos temidos de la carrera caen en la misma semana de una fecha decisiva.',
      optA: {
        label: 'Rendir al 100% en máquinas térmicas y en el estadio',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Motor a máxima eficiencia: aprobaste ambos ramos y fuiste figura.',
        outcomeFail: 'Recalentamiento sobre el cierre: faltó aire en los últimos minutos.',
      },
      optB: {
        label: 'Asegurar Termodinámica y administrar energía en cancha',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 0,
        outcomeSuccess: 'Aprobación limpia y partido inteligente sin desgaste.',
      },
    },
    {
      id: 'ev-icmec-3',
      tag: 'ING. MECÁNICA · DINÁMICA',
      title: 'Reparación exprés de implementos del plantel',
      description: 'Un arco móvil / soporte de entrenamiento se rompe justo antes de la práctica de definición.',
      optA: {
        label: 'Arreglar la estructura en 15 minutos y salvar la sesión',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Soluciones de ingeniería: entrenaron a tope y la puntería estuvo afilada.',
      },
      optB: {
        label: 'Cambiar la sesión a trabajo de potencia explosiva',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Adaptación inmediata y tremenda potencia en la fecha.',
      },
    },
  ]),

  'Ingeniería Civil Química': buildList([
    {
      id: 'ev-icqui-1',
      tag: 'ING. QUÍMICA · OPERACIONES UNITARIAS',
      title: 'Laboratorio de Operaciones Unitarias',
      description: 'Balances extensos en columnas y reactores te mantienen ocupado hasta la hora de entrenar.',
      optA: {
        label: 'Cerrar el balance en equipo y entrenar a ritmo alto',
        hint: '+2 OVR · +0.2 GPA · +2 stats',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Química perfecta en el laboratorio y en la cancha.',
      },
      optB: {
        label: 'Verificar cada cálculo y guardar energías',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Informe sobresaliente y frescura en el cierre del partido.',
      },
    },
    {
      id: 'ev-icqui-2',
      tag: 'ING. QUÍMICA · TERMOQUÍMICA',
      title: 'Control de Equilibrio Químico en plena definición',
      description: 'El control más largo del semestre se cruza con un duelo vital por la tabla.',
      optA: {
        label: 'Estudiar con precisión y liderar al equipo',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Equilibrio exacto: gran nota y actuación contundente.',
        outcomeFail: 'La fatiga del estudio se sintió en el tramo final.',
      },
      optB: {
        label: 'Asegurar el ramo y jugar con cabeza fría',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Promedio firme y rendimiento ordenado sin errores.',
      },
    },
    {
      id: 'ev-icqui-3',
      tag: 'ING. QUÍMICA · CATÁLISIS',
      title: 'Efecto catalizador en el camarín',
      description: 'El equipo atraviesa una racha fría y necesita una chispa que acelere la reacción.',
      optA: {
        label: 'Organizar una sesión de mística y presión alta',
        hint: '+1 OVR · +1 OVR equipo · +2 stats',
        ovrDelta: 1, gpaDelta: 0.1, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'Fuiste el catalizador exacto: el plantel despertó con una goleada.',
      },
      optB: {
        label: 'Subir tu propia intensidad en cada entrenamiento',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Tu nivel individual arrastró al resto hacia arriba.',
      },
    },
  ]),

  'Ingeniería Civil Telemática': buildList([
    {
      id: 'ev-ictel-1',
      tag: 'ING. TELEMÁTICA · REDES',
      title: 'Laboratorio de Routing y Ciberseguridad',
      description: 'Configuras topologías complejas justo antes del partido nocturno en el Campus.',
      optA: {
        label: 'Resolver el enrutamiento rápido y dirigir las transiciones',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Tus pases encontraron siempre la ruta más corta y sin latencia.',
      },
      optB: {
        label: 'Documentar la red al detalle y descansar',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Topología sin caídas y mente clara para competir.',
      },
    },
    {
      id: 'ev-ictel-2',
      tag: 'ING. TELEMÁTICA · STREAMING',
      title: 'Transmisión en vivo del partido para la carrera',
      description: 'Montas un enlace estable para que estudiantes y familias sigan el duelo de tu club en tiempo real.',
      optA: {
        label: 'Dejar el stream listo y lucirte frente a toda la audiencia',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'Cero lag en la transmisión y una victoria seguida por cientos de personas.',
      },
      optB: {
        label: 'Delegar la cámara y enfocarte al 100% en tu marca',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Concentración total que se tradujo en un partidazo.',
      },
    },
    {
      id: 'ev-ictel-3',
      tag: 'ING. TELEMÁTICA · TELECOM',
      title: 'Certamen de Comunicaciones Digitales',
      description: 'Modulación y espectro en semana bisagra del Intercarreras.',
      optA: {
        label: 'Doble esfuerzo entre apuntes y cancha',
        hint: '+2 OVR · +0.2 GPA (77% éxito)',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, successChance: 0.77, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Señal limpia en el examen y máxima sincronía con tus compañeros.',
        outcomeFail: 'Un poco de ruido en la concentración te costó un balón clave.',
      },
      optB: {
        label: 'Asegurar el ramo y dosificar esfuerzos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Excelente calificación y partido sólido sin errores.',
      },
    },
  ]),

  'Ingeniería en Construcción': buildList([
    {
      id: 'ev-icon-1',
      tag: 'ING. CONSTRUCCIÓN · OBRA',
      title: 'Visita técnica a obra en Temuco bajo lluvia',
      description: 'Casco, planos y terreno exigente toda la mañana antes del duelo vespertino.',
      optA: {
        label: 'Llevar esa firmeza a la marca defensiva',
        hint: '+2 OVR · +2 stats · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Fuiste una muralla de hormigón armado: nadie te superó en todo el partido.',
      },
      optB: {
        label: 'Terminar la cubicación y soltar piernas',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Presupuesto exacto y piernas livianas para definir.',
      },
    },
    {
      id: 'ev-icon-2',
      tag: 'ING. CONSTRUCCIÓN · ESTRUCTURAS',
      title: 'Certamen de Hormigón Armado y Topografía',
      description: 'Semana intensa de mediciones con estación total y cálculos estructurales.',
      optA: {
        label: 'Cumplir en topografía y sostener el bloque defensivo',
        hint: '+2 OVR · +0.25 GPA (77% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.77, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Cimientos sólidos en notas y una actuación de hierro en cancha.',
        outcomeFail: 'El cansancio del terreno te hizo llegar tarde a una cobertura.',
      },
      optB: {
        label: 'Blindar los ramos estructurales y dosificar minutos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Nota azul sin apuros y cierre serio en la segunda mitad.',
      },
    },
    {
      id: 'ev-icon-3',
      tag: 'ING. CONSTRUCCIÓN · PROYECTO',
      title: 'Construyendo un equipo desde los cimientos',
      description: 'El plantel renovó la mitad de sus titulares y necesita orden táctico urgente.',
      optA: {
        label: 'Armar una estructura defensiva sólida con todos',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo dejó de recibir goles fáciles y empezó a escalar en la tabla.',
      },
      optB: {
        label: 'Liderar en el área rival con presencia aérea',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.05, statBonus: 2,
        outcomeSuccess: 'Dominaste por arriba y marcaste diferencias en las pelotas detenidas.',
      },
    },
  ]),

  'Enfermería': buildList([
    {
      id: 'ev-enf-1',
      tag: 'SALUD · ENFERMERÍA CLÍNICA',
      title: 'Turno de 12 horas en el Hospital Hernán Henríquez',
      description: 'Sales del turno clínico en el hospital justo a tiempo para cambiarte e ir al Estadio UFRO.',
      optA: {
        label: 'Sacar coraje de turno y jugar el partido completo',
        hint: '+2 OVR · +2 stats · 16% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.16,
        outcomeSuccess: 'Una entrega admirable: te ovacionaron de pie por tu corazón en cancha.',
      },
      optB: {
        label: 'Hidratarte bien, descansar y entrar en el cierre',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Cuidaste tu cuerpo con criterio clínico y rendiste impecable al entrar.',
      },
    },
    {
      id: 'ev-enf-2',
      tag: 'SALUD · ENFERMERÍA URGENCIAS',
      title: 'Botiquín y primeros auxilios en plena fecha',
      description: 'Un compañero sufre un golpe fuerte en el calentamiento y tu reacción rápida marca la diferencia.',
      optA: {
        label: 'Aplicar vendaje y protocolo de evaluación inmediato',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Evitaste que se agravara la molestia y el plantel jugó con total confianza.',
      },
      optB: {
        label: 'Asistirlo y asumir también su carga ofensiva en cancha',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Vocación fuera y liderazgo total dentro del campo.',
      },
    },
    {
      id: 'ev-enf-3',
      tag: 'SALUD · ENFERMERÍA SIMULACIÓN',
      title: 'Evaluación ECOE en Centro de Simulación UFRO',
      description: 'Estaciones clínicas cronometradas ponen a prueba tus nervios días antes del duelo clave.',
      optA: {
        label: 'Usar esa sangre fría bajo presión en los minutos finales',
        hint: '+2 OVR · +0.3 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.3, statBonus: 1,
        outcomeSuccess: 'Aprobaste cada estación y en la cancha no te tembló el pulso.',
      },
      optB: {
        label: 'Repasar protocolos hasta asegurar nota sobresaliente',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Excelencia académica en la Facultad de Medicina.',
      },
    },
  ]),

  'Fonoaudiología': buildList([
    {
      id: 'ev-fono-1',
      tag: 'SALUD · FONOAUDIOLOGÍA VOZ',
      title: 'Técnica vocal para ordenar al equipo todo el partido',
      description: 'En canchas abiertas con viento de Temuco, hacerse escuchar sin quedarse afónico es un arte.',
      optA: {
        label: 'Dirigir las marcas con proyección vocal perfecta',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Ordenaste a todo el equipo desde atrás y cerraron cada espacio.',
      },
      optB: {
        label: 'Enfocarte en tu clínica vocal y juego silencioso',
        hint: '+2 OVR · +0.2 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1,
        outcomeSuccess: 'Hablaste con tu talento en el balón y brillaste en clínica.',
      },
    },
    {
      id: 'ev-fono-2',
      tag: 'SALUD · FONOAUDIOLOGÍA CLÍNICA',
      title: 'Atención de usuarios en Clínica Fonoaudiológica UFRO',
      description: 'Una agenda llena de terapias y fichas clínicas exige máxima organización semanal.',
      optA: {
        label: 'Completar fichas al día y entrenar velocidad de reacción',
        hint: '+2 OVR · +0.25 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 1,
        outcomeSuccess: 'Equilibrio admirable entre clínica y deporte universitario.',
      },
      optB: {
        label: 'Priorizar tus evaluaciones clínicas y dosificar',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Nota azul destacada y energía intacta para la siguiente fecha.',
      },
    },
    {
      id: 'ev-fono-3',
      tag: 'SALUD · FONOAUDIOLOGÍA AUDIOLOGÍA',
      title: 'Orientación espacial y comunicación sin mirar',
      description: 'Trabajas señales sonoras rápidas con tus compañeros para jugar a un toque.',
      optA: {
        label: 'Implementar códigos cortos en los entrenamientos',
        hint: '+2 OVR · +1 OVR equipo',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo trianguló de memoria ante la presión rival.',
      },
      optB: {
        label: 'Aprovechar esa lectura para sumar asistencias',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Tu visión y comunicación destrabaron un duelo cerradísimo.',
      },
    },
  ]),

  'Kinesiología': buildList([
    {
      id: 'ev-kine-1',
      tag: 'SALUD · KINESIOLOGÍA DEPORTIVA',
      title: 'Vendaje funcional y prevención para todo el plantel',
      description: 'Antes de una fecha clave varios titulares llegan tocados y confían en tus manos de Kine UFRO.',
      optA: {
        label: 'Realizar tapings y activación muscular al equipo completo',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Todos llegaron aptos a la cancha y jugaron a máxima intensidad.',
      },
      optB: {
        label: 'Aplicar protocolo preventivo propio y salir al 100%',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Cero molestias físicas y un despliegue atlético espectacular.',
      },
    },
    {
      id: 'ev-kine-2',
      tag: 'SALUD · KINESIOLOGÍA BIOMECÁNICA',
      title: 'Evaluación de salto y pisada en laboratorio de movimiento',
      description: 'Tienes acceso a los equipos de biomecánica de la Facultad de Medicina para medir tu rendimiento.',
      optA: {
        label: 'Corregir tu mecánica de frenado y cambio de dirección',
        hint: '+2 OVR · +2 stats · +0.25 GPA',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2,
        outcomeSuccess: 'Ganaste explosividad en el primer paso y bajaste tu riesgo articular.',
      },
      optB: {
        label: 'Publicar los hallazgos en tu seminario de carrera',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Seminario sobresaliente y rendimiento muy consistente.',
      },
    },
    {
      id: 'ev-kine-3',
      tag: 'SALUD · KINESIOLOGÍA INTERNADO',
      title: 'Rotación clínica en rehabilitación intensiva',
      description: 'Días largos en gimnasio terapéutico ponen a prueba tu resistencia física y académica.',
      optA: {
        label: 'Cumplir la rotación y entrenar con cargas inteligentes',
        hint: '+2 OVR · +0.2 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1,
        outcomeSuccess: 'Sabes escuchar a tu cuerpo mejor que nadie: semana perfecta.',
      },
      optB: {
        label: 'Priorizar el caso clínico y dosificar minutos',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Felicitación de tu guía clínico y piernas listas para playoffs.',
      },
    },
  ]),

  'Medicina': buildList([
    {
      id: 'ev-med-1',
      tag: 'SALUD · MEDICINA HOSPITAL',
      title: 'Post-turno en el Hospital Regional antes de jugar',
      description: 'Acabas de cerrar un turno exigente en Medicina Interna y el equipo te necesita en el partido estelar.',
      optA: {
        label: 'Jugar igual y dejar el alma por la camiseta',
        hint: '+2 OVR · +2 stats · 18% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2, injuryChance: 0.18,
        outcomeSuccess: 'Heroísmo puro: saliste del hospital directo a definir el clásico.',
      },
      optB: {
        label: 'Dormir tres horas clave y entrar en el segundo tiempo',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Decisión médica sabia: entraste lúcido y cambiaste el partido.',
      },
    },
    {
      id: 'ev-med-2',
      tag: 'SALUD · MEDICINA ANATOMÍA',
      title: 'Gimkana de Anatomía y Fisiopatología',
      description: 'Cientos de estructuras por memorizar justo en la semana de definición de grupos.',
      optA: {
        label: 'Estudio espaciado y no perderte la práctica táctica',
        hint: '+2 OVR · +0.3 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.3, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Aprobaste la gimkana y en cancha mostraste una claridad brutal.',
        outcomeFail: 'El cansancio de las guardias se notó en la precisión final.',
      },
      optB: {
        label: 'Blindar la evaluación y cuidar tu promedio de Medicina',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 0,
        outcomeSuccess: 'Nota destacada en la facultad sin perder el ritmo del campeonato.',
      },
    },
    {
      id: 'ev-med-3',
      tag: 'SALUD · MEDICINA DEPORTIVA',
      title: 'Pauta de salud y carga para la recta final',
      description: 'Ayudas al cuerpo técnico a detectar señales de sobreentrenamiento antes de playoffs.',
      optA: {
        label: 'Ajustar descansos del plantel junto al capitán',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo evitó lesiones musculares y llegó entero a las finales.',
      },
      optB: {
        label: 'Optimizar tu propia preparación física con evidencia',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Rendiste al límite sin sobrecargarte ni un milímetro.',
      },
    },
  ]),

  'Medicina Veterinaria': buildList([
    {
      id: 'ev-vet-1',
      tag: 'SALUD · MEDICINA VETERINARIA',
      title: 'Clínica de animales mayores en predio universitario',
      description: 'Madrugaste en terreno atendiendo ganado bajo la neblina de Temuco antes del día de partido.',
      optA: {
        label: 'Aprovechar el vigor del campo y jugar con garra',
        hint: '+2 OVR · +2 stats · 12% fatiga',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2, injuryChance: 0.12,
        outcomeSuccess: 'Fuerza y temple de campo: ganaste cada choque dividido.',
      },
      optB: {
        label: 'Cerrar el registro clínico y descansar antes del juego',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Excelente evaluación en terreno y buen cierre en cancha.',
      },
    },
    {
      id: 'ev-vet-2',
      tag: 'SALUD · VETERINARIA CIRUGÍA',
      title: 'Práctico de Anatomía y Cirugía Veterinaria',
      description: 'Una evaluación práctica exigente requiere máxima concentración la víspera de la fecha.',
      optA: {
        label: 'Llevar ese pulso quirúrgico a la definición frente al arco/aro',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Definición fría y exacta cuando el partido quemaba.',
      },
      optB: {
        label: 'Repasar suturas y asegurar nota sobresaliente',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Práctico aprobado con honores y cero estrés.',
      },
    },
    {
      id: 'ev-vet-3',
      tag: 'SALUD · VETERINARIA COMUNIDAD',
      title: 'Operativo veterinario y mística de carrera',
      description: 'Organizas un operativo de cuidado animal con compañeros que también integran el equipo.',
      optA: {
        label: 'Fortalecer el lazo del grupo dentro y fuera de cancha',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Unión total en el camarín que se notó en cada cobertura.',
      },
      optB: {
        label: 'Cumplir temprano y hacer sesión extra de definición',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Productividad total y actuación sobresaliente el fin de semana.',
      },
    },
  ]),

  'Nutrición y Dietética': buildList([
    {
      id: 'ev-nut-1',
      tag: 'SALUD · NUTRICIÓN DEPORTIVA',
      title: 'Plan de carga de carbohidratos para el clásico',
      description: 'Diseñas la pauta nutricional pre y post partido para tu equipo antes de una fecha de alta intensidad.',
      optA: {
        label: 'Aplicar la pauta a todo el plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Energía sostenida los 90 minutos: el rival se fundió y ustedes siguieron corriendo.',
      },
      optB: {
        label: 'Personalizar tu nutrición de alto rendimiento',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Tu potencia y recuperación dieron un salto evidente en toda la fecha.',
      },
    },
    {
      id: 'ev-nut-2',
      tag: 'SALUD · NUTRICIÓN CLÍNICA',
      title: 'Evaluación antropométrica en laboratorio UFRO',
      description: 'Mides composición corporal y gasto energético en semana de certámenes.',
      optA: {
        label: 'Usar los datos para ajustar tu peso de competencia ideal',
        hint: '+2 OVR · +0.25 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 1,
        outcomeSuccess: 'Más agilidad y explosividad sin perder fuerza en los duelos.',
      },
      optB: {
        label: 'Asegurar el informe clínico y entrenar moderado',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Nota destacada y balance impecable.',
      },
    },
    {
      id: 'ev-nut-3',
      tag: 'SALUD · NUTRICIÓN DIETOTERAPIA',
      title: 'Solemne de Dietoterapia en semana de playoffs',
      description: 'Muchos casos clínicos por resolver justo antes del cruce clave.',
      optA: {
        label: 'Estudiar con disciplina y jugar a tope',
        hint: '+2 OVR · +0.2 GPA (78% éxito)',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, successChance: 0.78, altOvrDelta: 0, altGpaDelta: -0.1,
        outcomeSuccess: 'Aprobaste Dietoterapia con nota alta y fuiste figura del duelo.',
        outcomeFail: 'El cansancio de los casos clínicos restó frescura en el cierre.',
      },
      optB: {
        label: 'Priorizar el examen y entrar fresco en la segunda mitad',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Excelente promedio y entrada limpia para cerrar el triunfo.',
      },
    },
  ]),

  'Obstetricia y Puericultura': buildList([
    {
      id: 'ev-obs-1',
      tag: 'SALUD · OBSTETRICIA',
      title: 'Turno clínico nocturno en Maternidad',
      description: 'Una guardia larga llena de adrenalina te enseña a mantener la calma bajo máxima presión.',
      optA: {
        label: 'Llevar esa templanza directamente a los momentos decisivos',
        hint: '+2 OVR · +2 stats · 14% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.14,
        outcomeSuccess: 'Después de un turno en Maternidad, ninguna presión en cancha te asusta.',
      },
      optB: {
        label: 'Priorizar recuperación post-turno y jugar el cierre',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Descansaste lo justo para aportar frescura y precisión.',
      },
    },
    {
      id: 'ev-obs-2',
      tag: 'SALUD · OBSTETRICIA CLÍNICA',
      title: 'Taller de simulación clínica y evaluación práctica',
      description: 'Los protocolos de la semana exigen precisión y trabajo coordinado en equipo.',
      optA: {
        label: 'Trasladar esa comunicación rápida al juego colectivo',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Coordinación perfecta en la sala de simulación y en la cancha.',
      },
      optB: {
        label: 'Asegurar nota máxima en el taller práctico',
        hint: '+1 OVR · +0.45 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Evaluación brillante y regularidad deportiva.',
      },
    },
    {
      id: 'ev-obs-3',
      tag: 'SALUD · OBSTETRICIA PROMOCIÓN',
      title: 'Jornada de salud universitaria en el Campus',
      description: 'Participas en una feria de bienestar estudiantil mientras preparas la fecha clave.',
      optA: {
        label: 'Motivar a tus compañeras y compañeros a llenar la barra',
        hint: '+1 OVR · +1 OVR equipo · +0.2 GPA',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Gran respaldo desde la galería en un triunfo trabajado.',
      },
      optB: {
        label: 'Cumplir tu bloque y cerrar una práctica intensa',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Llegaste afilado y resolviste jugadas clave.',
      },
    },
  ]),

  'Química y Farmacia': buildList([
    {
      id: 'ev-qyf-1',
      tag: 'SALUD · QUÍMICA Y FARMACIA',
      title: 'Solemne de Farmacología y Química Orgánica',
      description: 'Dos ramos icónicos de la carrera ponen al límite tus horarios antes del clásico.',
      optA: {
        label: 'Planificar bloques exactos y sostener tus entrenamientos',
        hint: '+2 OVR · +0.25 GPA (76% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.76, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Fórmula ganadora: aprobaste Orgánica y brillaste en el partido.',
        outcomeFail: 'Las síntesis orgánicas te robaron horas de sueño antes de jugar.',
      },
      optB: {
        label: 'Blindar ambos ramos y jugar un partido táctico',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 0,
        outcomeSuccess: 'Aprobación sólida y cero riesgo físico.',
      },
    },
    {
      id: 'ev-qyf-2',
      tag: 'SALUD · FARMACIA DEPORTIVA',
      title: 'Charla de antidopaje y suplementación segura',
      description: 'Tus compañeros dudan sobre suplementos comerciales y acuden a tu criterio farmacéutico.',
      optA: {
        label: 'Guiar al plantel con evidencia y evitar errores',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Plantel informado, sano y rindiendo limpio a tope.',
      },
      optB: {
        label: 'Usar el tema para tu seminario y entrenar técnica',
        hint: '+2 OVR · +0.2 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1,
        outcomeSuccess: 'Seminario destacado y muy buena fecha en cancha.',
      },
    },
    {
      id: 'ev-qyf-3',
      tag: 'SALUD · LABORATORIO GALÉNICA',
      title: 'Laboratorio de Farmacotecnia al límite',
      description: 'Preparaciones magistrales de alta precisión justo el día de entrenamiento táctico.',
      optA: {
        label: 'Llevar esa precisión exacta a cada pase y remate',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Dosis exacta de potencia y técnica en el momento justo.',
      },
      optB: {
        label: 'Terminar el informe sin fallas y soltar piernas',
        hint: '+1 OVR · +0.4 GPA',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Nota impecable y frescura para la definición.',
      },
    },
  ]),

  'Tecnología Médica': buildList([
    {
      id: 'ev-tm-1',
      tag: 'SALUD · TECNOLOGÍA MÉDICA',
      title: 'Práctico de microscopía y diagnóstico de precisión',
      description: 'Horas de observación minuciosa en laboratorio afinan tu concentración visual antes de competir.',
      optA: {
        label: 'Aprovechar ese ojo clínico para leer los espacios en cancha',
        hint: '+2 OVR · +2 stats · +0.2 GPA',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2,
        outcomeSuccess: 'Detectaste el hueco defensivo del rival al instante.',
      },
      optB: {
        label: 'Cerrar el práctico con nota máxima y descansar',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Diagnóstico perfecto en laboratorio y buen rendimiento.',
      },
    },
    {
      id: 'ev-tm-2',
      tag: 'SALUD · TEC. MÉDICA IMAGENOLOGÍA',
      title: 'Turno en laboratorio clínico e imagenología',
      description: 'Rotaciones hospitalarias te obligan a ajustar tus horarios de entrenamiento nocturno.',
      optA: {
        label: 'Entrenar en el bloque de la tarde y no perder ritmo',
        hint: '+2 OVR · +0.2 GPA · 10% fatiga',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 2, injuryChance: 0.1,
        outcomeSuccess: 'Compromiso total: excelente rotación y nivel altísimo en cancha.',
      },
      optB: {
        label: 'Asegurar tus protocolos clínicos y jugar con inteligencia',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 1,
        outcomeSuccess: 'Cero desgaste y eficacia cuando entraste a definir.',
      },
    },
    {
      id: 'ev-tm-3',
      tag: 'SALUD · TEC. MÉDICA SALUD',
      title: 'Chequeo preventivo para el equipo',
      description: 'Coordinas una campaña de control preventivo para compañeros deportistas de la facultad.',
      optA: {
        label: 'Sumar a todo el plantel y fortalecer la unión',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'El grupo llegó sano, unido y motivado a los duelos clave.',
      },
      optB: {
        label: 'Cumplir tu turno y entrenar definición extra',
        hint: '+2 OVR · +2 stats',
        ovrDelta: 2, gpaDelta: 0.1, statBonus: 2,
        outcomeSuccess: 'Precisión quirúrgica en cada intervención ofensiva.',
      },
    },
  ]),

  'Terapia Ocupacional': buildList([
    {
      id: 'ev-to-1',
      tag: 'SALUD · TERAPIA OCUPACIONAL',
      title: 'Diseño de rutinas y equilibrio ocupacional',
      description: 'Aplicas lo aprendido en tu carrera para balancear estudio, descanso, vida social y deporte.',
      optA: {
        label: 'Compartir tu método de rutinas con el plantel',
        hint: '+1 OVR · +1 OVR equipo · +0.3 GPA',
        ovrDelta: 1, gpaDelta: 0.3, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Menos estrés y mejor asistencia en cada entrenamiento de la temporada.',
      },
      optB: {
        label: 'Perfeccionar tu propia agenda atleta-estudiante',
        hint: '+2 OVR · +0.35 GPA',
        ovrDelta: 2, gpaDelta: 0.35, statBonus: 1,
        outcomeSuccess: 'Equilibrio envidiable que disparó tu rendimiento sostenido.',
      },
    },
    {
      id: 'ev-to-2',
      tag: 'SALUD · TERAPIA OCUPACIONAL REHAB',
      title: 'Taller de órtesis y rehabilitación funcional',
      description: 'Confeccionas apoyos ergonómicos en taller práctico justo antes de una fecha exigente.',
      optA: {
        label: 'Aplicar destreza manual y coordinación en cancha',
        hint: '+2 OVR · +2 stats · +0.15 GPA',
        ovrDelta: 2, gpaDelta: 0.15, statBonus: 2,
        outcomeSuccess: 'Control fino y coordinación sobresaliente en las jugadas difíciles.',
      },
      optB: {
        label: 'Pulir tu entrega de taller y dosificar el cuerpo',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'Nota sobresaliente y piernas descansadas para competir.',
      },
    },
    {
      id: 'ev-to-3',
      tag: 'SALUD · TERAPIA OCUPACIONAL COMUNIDAD',
      title: 'Práctica territorial e inclusión deportiva',
      description: 'Lideras talleres recreativos comunitarios que renuevan tu motivación por el deporte.',
      optA: {
        label: 'Llevar esa alegría competitiva al camarín',
        hint: '+1 OVR · +1 OVR equipo · +2 stats',
        ovrDelta: 1, gpaDelta: 0.2, statBonus: 2, teamOvrBoost: 1,
        outcomeSuccess: 'El equipo jugó suelto, unido y disfrutando cada pelota.',
      },
      optB: {
        label: 'Integrar la experiencia en tu informe de práctica',
        hint: '+1 OVR · +0.4 GPA · +1 stat',
        ovrDelta: 1, gpaDelta: 0.4, statBonus: 1,
        outcomeSuccess: 'Excelente evaluación académica y rendimiento firme.',
      },
    },
  ]),

  'Odontología': buildList([
    {
      id: 'ev-odo-1',
      tag: 'ODONTOLOGÍA · CLÍNICA CODA',
      title: 'Paciente reprogramó sillón en la Clínica Odontológica',
      description: 'Tu paciente de Operatoria llegó atrasado a la CODA UFRO y choca con el calentamiento del partido.',
      optA: {
        label: 'Atender impecable y correr al estadio para entrar encendido',
        hint: '+2 OVR · +0.25 GPA · +2 stats',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2,
        outcomeSuccess: 'Cerraste el requisito clínico y entraste a dar vuelta el partido.',
      },
      optB: {
        label: 'Priorizar la atención clínica y cuidar tu evaluación',
        hint: '+1 OVR · +0.45 GPA',
        ovrDelta: 1, gpaDelta: 0.45, statBonus: 0,
        outcomeSuccess: 'El docente felicitó tu criterio y aseguraste el requisito del semestre.',
      },
    },
    {
      id: 'ev-odo-2',
      tag: 'ODONTOLOGÍA · PRECLÍNICO',
      title: 'Protector bucal a medida y prevención en cancha',
      description: 'En el laboratorio preclínico confeccionas protectores deportivos para compañeros de contacto fuerte.',
      optA: {
        label: 'Equipar al plantel para los cruces más físicos',
        hint: '+1 OVR · +1 OVR equipo · +0.25 GPA',
        ovrDelta: 1, gpaDelta: 0.25, statBonus: 1, teamOvrBoost: 1,
        outcomeSuccess: 'Todo el equipo entró sin miedo a los duelos divididos.',
      },
      optB: {
        label: 'Aprobar el práctico con perfección y entrenar definición',
        hint: '+2 OVR · +0.2 GPA · +1 stat',
        ovrDelta: 2, gpaDelta: 0.2, statBonus: 1,
        outcomeSuccess: 'Pulso de cirujano dentista en el laboratorio y en la definición.',
      },
    },
    {
      id: 'ev-odo-3',
      tag: 'ODONTOLOGÍA · CIRUGÍA Y ENDODONCIA',
      title: 'Semana crítica de requisitos clínicos en la facultad',
      description: 'Te falta cerrar una endodoncia compleja la misma semana que se define la clasificación.',
      optA: {
        label: 'Organizar tu agenda al minuto y rendir en ambos frentes',
        hint: '+2 OVR · +0.25 GPA (77% éxito)',
        ovrDelta: 2, gpaDelta: 0.25, statBonus: 2, successChance: 0.77, altOvrDelta: 0, altGpaDelta: -0.15,
        outcomeSuccess: 'Requisito clínico aprobado y actuación determinante en el clásico.',
        outcomeFail: 'El estrés de los requisitos se notó en la precisión del segundo tiempo.',
      },
      optB: {
        label: 'Asegurar el requisito clínico y entrar fresco en el cierre',
        hint: '+1 OVR · +0.5 GPA',
        ovrDelta: 1, gpaDelta: 0.5, statBonus: 1,
        outcomeSuccess: 'Cero atrasos clínicos y gran aporte en los últimos minutos.',
      },
    },
  ]),
};

function normalizeCareerKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const NORMALIZED_CAREER_INDEX: Record<string, LeyendasGameEvent[]> = Object.fromEntries(
  Object.entries(CAREER_EXCLUSIVE_EVENTS).map(([careerName, events]) => [
    normalizeCareerKey(careerName),
    events,
  ])
);

export function getCareerExclusiveEvents(careerName: string): LeyendasGameEvent[] {
  const exact = CAREER_EXCLUSIVE_EVENTS[careerName];
  if (exact && exact.length > 0) return exact;

  const norm = normalizeCareerKey(careerName);
  const byNorm = NORMALIZED_CAREER_INDEX[norm];
  if (byNorm && byNorm.length > 0) return byNorm;

  // Partial substring fallback for legacy or abbreviated career strings
  for (const [key, events] of Object.entries(NORMALIZED_CAREER_INDEX)) {
    if (key.includes(norm) || norm.includes(key)) {
      return events;
    }
  }

  return CAREER_EXCLUSIVE_EVENTS['Ingeniería Civil (Plan Común)'];
}

export function getCareerExclusiveEvent(
  careerName: string,
  seedIndex: number
): LeyendasGameEvent {
  const list = getCareerExclusiveEvents(careerName);
  const safeIndex = Math.abs(Math.floor(seedIndex)) % list.length;
  return list[safeIndex];
}
