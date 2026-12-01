begin;
select set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
set local role authenticated;
select (season_recap())->'me'->>'rank' rank, (season_recap())->>'orgs' orgs, jsonb_array_length((season_recap())->'prizes') premi, (season_recap())->'tournaments' tornei, (season_recap())->>'division_now' serie;
select * from season_list();
select count(*) righe_visibili from season_final;
rollback;
