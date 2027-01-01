-- FORMA DE PAGO ELEGIDA AL DAR DE ALTA
--
-- Antes se le preguntaba a la clienta al firmar. Era el sitio equivocado: para
-- cuando ella abre el contrato, el programa ya está vendido y la forma de pago
-- pactada, así que preguntárselo otra vez solo abría la puerta a que lo marcado
-- en el contrato no coincidiera con lo que se le cobra.
--
-- Ahora la elige la coach a la vez que el contrato, y vive aquí. De aquí pasa a
-- la casilla del Anexo III del PDF y a `contract_signatures.forma_pago`. Si la
-- asignación no la trae, el contrato sale con esa casilla en blanco y la firma
-- se bloquea.
--
-- Valores: 'unico' (transferencia o enlace), 'financiacion' (Sequra),
-- 'cuotas' (fraccionado cobrado por nosotros).
alter table contract_assignments add column if not exists forma_pago text;

comment on column contract_assignments.forma_pago is
  'Forma de pago pactada, elegida por la coach al asignar el contrato: unico | financiacion | cuotas. Se estampa en el Anexo III del PDF firmado.';

-- Las 42 asignaciones ya firmadas se quedan como están: el contrato está
-- firmado y rellenarlo ahora sería inventar un dato que nadie marcó.
