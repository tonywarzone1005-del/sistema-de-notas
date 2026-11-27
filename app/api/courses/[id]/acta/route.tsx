import { sql } from '@/lib/db';
import { renderToStream } from '@react-pdf/renderer';
import { ActaPDF } from '@/lib/acta-pdf';
import { NextRequest } from 'next/server';

// FIX: evitar que Next.js cachee el PDF.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface ActaEstudiante {
  nombre: string;
  cedula: string;
  asistencia: number;
  notas: { nombre: string; nota: number | null }[];
  notaFinal: number | null;
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const courseId = params.id;

  const { rows: [course] } = await sql`
    SELECT c.codigo, c.nombre, m.tramo, p.nombre as periodo
    FROM curso c
    JOIN materia m ON c.materia_id = m.id
    JOIN periodo p ON c.periodo_id = p.id
    WHERE c.id = ${courseId}
  `;
  if (!course) return new Response('Curso no encontrado', { status: 404 });

  // Traemos tambien el porcentaje de cada evaluacion para recalcular la nota final al vuelo.
  const { rows: students } = await sql`
    SELECT e.nombre, e.cedula, i.asistencia, i.nota_final,
           json_agg(
             json_build_object(
               'nombre', pe.nombre,
               'nota', ev.nota,
               'porcentaje', pe.porcentaje
             ) ORDER BY pe.orden
           ) as notas
    FROM inscripcion i
    JOIN estudiante e ON i.estudiante_id = e.id
    LEFT JOIN evaluacion ev ON ev.inscripcion_id = i.id
    LEFT JOIN plan_evaluacion pe ON ev.plan_evaluacion_id = pe.id
    WHERE i.curso_id = ${courseId}
    GROUP BY e.nombre, e.cedula, i.asistencia, i.nota_final
    ORDER BY e.nombre
  `;

  const estudiantes: ActaEstudiante[] = students.map((s: Record<string, unknown>) => {
    const asistencia = (s.asistencia as number) ?? 0;
    const notasRaw = (s.notas as { nombre: string; nota: number | null; porcentaje: number }[]) || [];

    let notaFinal: number | null = null;
    if (asistencia < 75) {
      notaFinal = 0.0;
    } else if (notasRaw.length > 0 && notasRaw.every(n => n.nota !== null && n.nota !== undefined)) {
      const suma = notasRaw.reduce((acc, n) => acc + (n.nota as number) * (n.porcentaje / 100), 0);
      notaFinal = parseFloat(suma.toFixed(2));
    } else {
      notaFinal = (s.nota_final as number | null) ?? null;
    }

    return {
      nombre: s.nombre as string,
      cedula: s.cedula as string,
      asistencia,
      notas: notasRaw.map(n => ({ nombre: n.nombre, nota: n.nota })),
      notaFinal,
    };
  });

  const data = {
    curso: course.nombre as string,
    codigo: course.codigo as string,
    tramo: course.tramo as number,
    periodo: course.periodo as string,
    estudiantes,
  };

  const stream = await renderToStream(<ActaPDF data={data} />);
  return new Response(stream as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename=acta_${course.codigo}.pdf`,
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    },
  });
}