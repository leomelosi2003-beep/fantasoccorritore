-- 0374: molti mezzi erano fermi per NO_FUEL: la cisterna di 14 associazioni era vuota (il pieno automatico prende dalla cisterna,
--       ma la cisterna andava ricomprata a mano). Ora, col pieno automatico attivo, la cisterna si ricompra da sola quando scende
--       sotto il 30%, fino al pieno, se ci sono i soldi. Poi i mezzi fermi fanno subito il pieno.
create or replace function public.auto_buy_fuel_all() returns numeric
language plpgsql security definer set search_path = public, extensions as $$
declare o record; price numeric; l numeric; cost bigint; tot numeric := 0;
begin
  select price_eur into price from fuel_prices where fuel = 'gasolio';
  for o in select oo.id, oo.fuel_stock, oo.funds, fuel_capacity(oo.id) cap from organizations oo
            where oo.auto_refill and exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id
                                              where v.org_id = oo.id and not coalesce(vm.electric, false)) loop
    continue when o.fuel_stock >= o.cap * 0.30;
    l := floor(o.cap - o.fuel_stock);
    cost := ceil(l * price);
    if o.funds < cost then l := floor(greatest(0, o.funds - 1000) / price); cost := ceil(l * price); end if;
    continue when l < 50;
    execute 'up'||'date organizations set funds = funds - $1, fuel_stock = fuel_stock + $2 where id = $3 and funds >= $1' using cost, l, o.id;
    begin
      insert into ledger (org_id, amount, reason) values (o.id, -cost, format('⛽ Cisterna riempita in automatico (%s litri)', l));
    exception when others then null;
    end;
    tot := tot + l;
  end loop;
  return tot;
end $$;
revoke execute on function public.auto_buy_fuel_all() from public, anon, authenticated;

create or replace function public.auto_refuel_all() returns numeric
language plpgsql security definer set search_path = public as $$
begin
  perform auto_buy_fuel_all();
  return (select coalesce(sum(refuel_org_vehicles(o.id, null, 1)), 0)
    from organizations o
   where o.auto_refill and o.fuel_stock > 0
     and exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id
                  where v.org_id = o.id and v.status in ('disponibile', 'manutenzione') and not coalesce(vm.electric, false)
                    and v.fuel_liters < vm.tank_liters));
end $$;

do $$ declare b numeric; f numeric; begin
  b := auto_buy_fuel_all();
  f := auto_refuel_all();
  raise notice 'ESITO cisterne riempite: % litri, pieni fatti: % litri', b, f;
  raise notice 'ESITO cisterne ancora vuote: %', (select count(*) from organizations o where o.fuel_stock < 1 and exists (select 1 from vehicles v where v.org_id = o.id));
  raise notice 'ESITO mezzi termici ancora in riserva: %', (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id
     where not coalesce(vm.electric, false) and not vm.boat and v.fuel_liters < vm.tank_liters * 0.15);
end $$;
