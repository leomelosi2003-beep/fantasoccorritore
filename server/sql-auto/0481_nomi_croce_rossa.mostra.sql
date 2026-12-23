-- 0481: nomi che richiamano la Croce Rossa Italiana (protetti per legge) in associazioni, sedi, mezzi, alleanze
select 'associazione' tipo, name from organizations where name ~* 'croce\s*rossa|\mc\.?r\.?i\.?\M|red\s*cross'
union all select 'sede', name from bases where name ~* 'croce\s*rossa|\mc\.?r\.?i\.?\M|red\s*cross'
union all select 'mezzo', call_sign from vehicles where call_sign ~* 'croce\s*rossa|red\s*cross|^cri\M'
union all select 'alleanza', name from alliances where name ~* 'croce\s*rossa|\mc\.?r\.?i\.?\M|red\s*cross'
limit 60;
select count(*) assoc_rosso_bianco from organizations where org_type = 'rosso_bianco';
