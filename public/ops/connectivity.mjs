// Invalid input exercises the same HTTP route without spending quota or sending case data.
export async function checkConnection(send=fetch){
 try{
  const response=await send('/api/attribution',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:'{}',signal:AbortSignal.timeout(3500),redirect:'error'
  });
  return response.status===400&&(await response.json()).code==='INVALID_INPUT';
 }catch{return false;}
}
