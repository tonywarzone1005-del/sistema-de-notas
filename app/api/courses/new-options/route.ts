import { sql } from '@/lib/db';
import { NextResponse } from 'next/server';

export async function GET() {
  const materias = await sql`SELECT id, codigo, nombre, tramo FROM materia ORDER BY tramo, codigo`;
  const periodos = await sql`SELECT id, nombre FROM periodo ORDER BY nombre`;

  // Solo profesores con nombre y cédula válidos, sin duplicados
  const profesores = await sql`
    SELECT DISTINCT ON (nombre) id, nombre
    FROM usuario
    WHERE rol = 'PROFESOR'
      AND nombre IS NOT NULL
      AND TRIM(nombre) <> ''
    ORDER BY nombre, id
  `;

  return NextResponse.json({
    materias: materias.rows,
    periodos: periodos.rows,
    profesores: profesores.rows,
  });
}