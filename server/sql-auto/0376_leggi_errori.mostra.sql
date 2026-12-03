select at::text, page, left(message, 200) msg, left(regexp_replace(stack, '\s+', ' ', 'g'), 300) stack from client_errors order by at desc limit 15;
