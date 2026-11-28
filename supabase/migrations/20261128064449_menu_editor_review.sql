create schema if not exists private;
create table public.menu_public (
 product_id uuid primary key,
 payload jsonb not null,
 reviewed boolean not null default false,
 reviewed_at timestamptz
);
create table public.menu_management (
 product_id uuid primary key references public.menu_public(product_id),
 draft jsonb not null,
 version integer not null default 1,
 updated_at timestamptz not null default now(),
 reviewed_by text
);
create table public.menu_history (
 id bigint generated always as identity primary key,
 product_id uuid not null references public.menu_public(product_id),
 actor text not null,
 action text not null,
 before_payload jsonb not null,
 after_payload jsonb not null,
 note text not null default '',
 created_at timestamptz not null default now()
);
create index menu_history_product_date on public.menu_history(product_id,created_at desc);
alter table public.menu_public enable row level security;
alter table public.menu_management enable row level security;
alter table public.menu_history enable row level security;
revoke all on public.menu_public,public.menu_management,public.menu_history from anon,authenticated;
grant select on public.menu_public to anon,authenticated;
grant select on public.menu_management,public.menu_history to authenticated;
create policy menu_public_read on public.menu_public for select to anon,authenticated using(true);
create policy menu_management_read on public.menu_management for select to authenticated using((select auth.jwt()->'app_metadata'->>'role') in ('admin','photo_editor'));
create policy menu_history_read on public.menu_history for select to authenticated using((select auth.jwt()->'app_metadata'->>'role') in ('admin','photo_editor'));
-- Privileged implementation is outside the exposed schema. It verifies the current
-- account, validates the entire payload and writes publication + audit atomically.
create function private.save_menu_item(p_id uuid,p_payload jsonb,p_version integer,p_publish boolean,p_review boolean,p_note text)
returns integer language plpgsql security definer set search_path='' as $$
declare m public.menu_management; oldpub public.menu_public; actor_email text; role_name text; new_review boolean; k text; v jsonb;
begin
 if auth.uid() is null then raise exception 'Acesso não autorizado.'; end if;
 select email,raw_app_meta_data->>'role' into actor_email,role_name from auth.users where id=auth.uid();
 if role_name is null or role_name not in ('admin','photo_editor') then raise exception 'Acesso não autorizado.'; end if;
 select * into m from public.menu_management where product_id=p_id for update;
 if not found then raise exception 'Produto não encontrado.'; end if;
 if m.version<>p_version then raise exception 'Outra pessoa alterou este produto. Reabra a ficha para atualizar.'; end if;
 select * into oldpub from public.menu_public where product_id=p_id;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or not (p_payload ?& array['price','active','featured','source','review','option_prices'])
 or (select count(*) from jsonb_object_keys(p_payload))<>6 then raise exception 'Ficha incompleta.'; end if;
 if jsonb_typeof(p_payload->'price')<>'number' or (p_payload->>'price')::numeric<0 or (p_payload->>'price')::numeric>10000000 or (p_payload->>'price')::numeric<>trunc((p_payload->>'price')::numeric)
 or jsonb_typeof(p_payload->'active')<>'boolean' or jsonb_typeof(p_payload->'featured')<>'boolean'
 or jsonb_typeof(p_payload->'source')<>'array' or jsonb_typeof(p_payload->'review')<>'array' or jsonb_typeof(p_payload->'option_prices')<>'object' then raise exception 'Valores inválidos.'; end if;
 for v in select value from jsonb_array_elements((p_payload->'source')||(p_payload->'review')) loop
 if jsonb_typeof(v)<>'string' or (v#>>'{}') not in ('Glúten','Leite','Ovos','Peixe','Soja','Castanhas','Amendoim','Crustáceos','Moluscos','Gergelim','Outros') then raise exception 'Alergênico inválido.'; end if;
 end loop;
 if exists(select 1 from jsonb_array_elements_text(p_payload->'source') s where p_payload->'review' ? s.value) then raise exception 'Marcação duplicada.'; end if;
 if (select array_agg(key order by key) from jsonb_object_keys(p_payload->'option_prices') key) is distinct from (select array_agg(key order by key) from jsonb_object_keys(oldpub.payload->'option_prices') key) then raise exception 'As opções do produto não podem ser alteradas.'; end if;
 for k,v in select * from jsonb_each(p_payload->'option_prices') loop
 if jsonb_typeof(v)<>'number' or (v#>>'{}')::numeric<0 or (v#>>'{}')::numeric>10000000 or (v#>>'{}')::numeric<>trunc((v#>>'{}')::numeric) then raise exception 'Preço de adicional inválido.'; end if;
 end loop;
 if length(coalesce(p_note,''))>1000 then raise exception 'Observação muito longa.'; end if;
 if exists(select 1 from jsonb_array_elements_text((oldpub.payload->'source')||(oldpub.payload->'review')) a where not ((p_payload->'source')||(p_payload->'review') ? a.value)) and length(trim(coalesce(p_note,'')))<5 then raise exception 'Explique a remoção de alergênicos no campo de observação.'; end if;
 if p_review and (not p_publish or jsonb_array_length(p_payload->'review')>0) then raise exception 'Resolva as marcações a confirmar antes de concluir a revisão.'; end if;
 new_review := p_review or (oldpub.reviewed and oldpub.payload->'source'=p_payload->'source' and oldpub.payload->'review'=p_payload->'review');
 update public.menu_management set draft=p_payload,version=version+1,updated_at=now(),reviewed_by=case when p_publish and p_review then actor_email when p_publish and not new_review then null else reviewed_by end where product_id=p_id;
 if p_publish then
 update public.menu_public set payload=p_payload,reviewed=new_review,reviewed_at=case when p_review then now() when new_review then reviewed_at else null end where product_id=p_id;
 end if;
 insert into public.menu_history(product_id,actor,action,before_payload,after_payload,note) values(p_id,actor_email,case when p_review then 'REVISADO' when p_publish then 'PUBLICADO' else 'RASCUNHO' end,case when p_publish then oldpub.payload else m.draft end,p_payload,coalesce(p_note,''));
 return m.version+1;
end;$$;
revoke all on function private.save_menu_item(uuid,jsonb,integer,boolean,boolean,text) from public;
grant usage on schema private to authenticated;
grant execute on function private.save_menu_item(uuid,jsonb,integer,boolean,boolean,text) to authenticated;
create function public.save_menu_item(p_id uuid,p_payload jsonb,p_version integer,p_publish boolean default false,p_review boolean default false,p_note text default '')
returns integer language sql security invoker set search_path='' as $$ select private.save_menu_item(p_id,p_payload,p_version,p_publish,p_review,p_note); $$;
revoke all on function public.save_menu_item(uuid,jsonb,integer,boolean,boolean,text) from public,anon;
grant execute on function public.save_menu_item(uuid,jsonb,integer,boolean,boolean,text) to authenticated;
