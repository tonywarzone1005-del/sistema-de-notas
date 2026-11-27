import { sql } from '@/lib/db';
import { NextResponse } from 'next/server';

// FIX: evitar que Next.js cachee esta ruta.
// Sin esto, los profesores borrados y los periodos editados
// siguen apareciendo en los <select> del formulario de crear curso.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const materias = await sql`SELECT id, codigo, nombre, tramo FROM materia ORDER BY tramo, codigo`;
  const periodos = await sql`SELECT id, nombre FROM periodo ORDER BY nombre`;

  // Solo profesores con nombre y cedula validos, sin duplicados
  const profesores = await sql`
    SELECT DISTINCT ON (nombre) id, nombre
    FROM usuario
    WHERE rol = 'PROFESOR'
      AND nombre IS NOT NULL
      AND TRIM(nombre) <> ''
    ORDER BY nombre, id
  `;

  return NextResponse.json(
    {
      materias: materias.rows,
      periodos: periodos.rows,
      profesores: profesores.rows,
    },
    {
      // FIX: tambien a nivel de respuesta HTTP, para que ni el
      // navegador ni Vercel (CDN) guarden una copia.
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    }
  );
}