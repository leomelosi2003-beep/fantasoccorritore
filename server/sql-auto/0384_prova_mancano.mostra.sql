begin;
select set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
set local role authenticated;
select my_crew_shortage();
rollback;
