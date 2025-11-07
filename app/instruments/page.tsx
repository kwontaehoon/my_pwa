import { createClient } from '@/utils/supabase/server';
import Client from './client';

export default async function Instruments() {
  const supabase = await createClient();
  const { data: instruments } = await supabase.from("boards").select();
  return (
    <Client />
  )
}