// Dados fictícios. Uso: SEED_EMAIL=seu@email npm run db:seed   (ou defina SEED_EMAIL em .env.db)
exports.seed = async knex => {
  const email = process.env.SEED_EMAIL
  if (!email) throw new Error('Defina SEED_EMAIL (e-mail do usuário criado em Authentication → Users)')
  const user = await knex('auth.users').where({ email }).first('id')
  if (!user) throw new Error(`Usuário ${email} não encontrado. Crie-o antes no Supabase.`)
  const owner_id = user.id
  await knex('expenses').where('description', 'like', '[DEMO]%').del()
  const old = knex('patients').where('full_name', 'like', '[DEMO]%').select('id')
  await knex('appointments').whereIn('patient_id', old).del()
  await knex('appointment_series').whereIn('patient_id', knex('patients').where('full_name', 'like', '[DEMO]%').select('id')).del()
  await knex('patients').where('full_name', 'like', '[DEMO]%').del()

  const base = { owner_id, birth_date: '1990-01-01', address: 'Rua Exemplo, 100 - São Paulo/SP', emergency_relation: 'Familiar' }
  const pts = await knex('patients').insert([
    { ...base, full_name: '[DEMO] Ana Souza', cpf: '000.000.000-01', email: 'ana@exemplo.com', phone: '(11) 90000-0001', emergency_name: 'Carlos Souza', emergency_phone: '(11) 90000-1001', session_price: 200, cancel_price: 100 },
    { ...base, full_name: '[DEMO] Bruno Lima', cpf: '000.000.000-02', email: 'bruno@exemplo.com', phone: '(11) 90000-0002', emergency_name: 'Marta Lima', emergency_phone: '(11) 90000-1002', session_price: 180, cancel_price: 90 },
    { ...base, full_name: '[DEMO] Carla Dias', cpf: '000.000.000-03', email: 'carla@exemplo.com', phone: '(11) 90000-0003', emergency_name: 'Paulo Dias', emergency_phone: '(11) 90000-1003', session_price: 220, cancel_price: 110 },
  ]).returning('id')

  const hours = [9, 11, 15], statuses = ['confirmed', 'confirmed', 'no_show', 'cancelled'], rows = []
  const today = new Date(); today.setHours(0, 0, 0, 0)
  pts.forEach((p, i) => { for (let w = -3; w <= 3; w++) {
    const s = new Date(today); s.setDate(s.getDate() + w * 7); s.setHours(hours[i])
    rows.push({ owner_id, patient_id: p.id, start_at: s, end_at: new Date(+s + 50 * 60000), status: w < 0 ? statuses[(w + 10 + i) % 4] : 'scheduled' }) } })
  await knex('appointments').insert(rows)

  const m = new Date(today.getFullYear(), today.getMonth(), 1), day = n => new Date(m.getFullYear(), m.getMonth(), n)
  await knex('expenses').insert([
    { owner_id, description: '[DEMO] Aluguel da sala', amount: 1500, due_date: day(5), recurring: 'monthly' },
    { owner_id, description: '[DEMO] Internet', amount: 120, due_date: day(10), recurring: 'monthly' },
    { owner_id, description: '[DEMO] Anuidade CRP', amount: 600, due_date: day(15), recurring: 'yearly' },
  ])
  console.log('Seed demo aplicado para', email)
}
