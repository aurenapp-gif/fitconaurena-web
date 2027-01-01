-- Blindaje del contrato: lo que se pactó sobre el pago, y constancia de que el
-- documento salió entero.
--
-- POR QUÉ. Los 42 contratos firmados hasta ahora no dicen cómo se paga: el PDF
-- tiene las casillas (pago único / financiación / cuotas) y un hueco para el
-- día de cargo, y la app no rellenaba ninguna. Tampoco consta si la clienta
-- contrataba como consumidora o como profesional, de lo que depende que tenga
-- o no los catorce días de desistimiento. Ahora se pregunta, se estampa en el
-- PDF y se guarda aquí, que es donde se puede consultar y sumar.

alter table public.contract_signatures
  add column if not exists forma_pago       text,   -- unico | financiacion | cuotas
  add column if not exists dia_cargo        smallint,
  add column if not exists derechos_imagen  text,   -- si | anonimo | no
  add column if not exists usos_imagen      text[],
  add column if not exists canales_imagen   text[],
  -- Lo que quedó mal en el documento terminado. Vacío o null = salió entero.
  -- Se guarda aunque la firma se rechace: así se ve que pasó.
  add column if not exists revision_fallos  jsonb,
  -- false = la plantilla no tenía campos de formulario y los datos fueron a
  -- una página añadida al final en vez de a los huecos del contrato.
  add column if not exists relleno_en_sitio boolean;

comment on column public.contract_signatures.forma_pago is
  'Forma de pago marcada en el Anexo III. Null en las firmas anteriores a enero de 2027, que salieron sin marcar.';
comment on column public.contract_signatures.dia_cargo is
  'Día del mes pactado para el cargo de la cuota (1-28). Null en pago único.';

-- Para la pantalla de impagos: se consulta por clienta y por forma de pago.
create index if not exists contract_signatures_forma_pago_idx
  on public.contract_signatures (forma_pago) where forma_pago is not null;
