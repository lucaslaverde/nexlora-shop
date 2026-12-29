-- Nexlora Shop · 29 de diciembre de 2026 · Ruta de búsqueda fija en 20 funciones
-- Las funciones de cálculo buscan siempre en el esquema public (aviso 0011 de Supabase). No cambia lo que hacen.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.proname in (
    'nx_class', 'nx_code_error', 'nx_combines', 'nx_combines_all', 'nx_combos', 'nx_esc', 'nx_items_html', 'nx_line_in', 'nx_lines', 'nx_live', 'nx_money', 'nx_need', 'nx_okwith', 'nx_phone', 'nx_prod_offs', 'nx_rule', 'nx_same_person', 'nx_sha', 'nx_value', 'nx_wompi_mode') loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;
