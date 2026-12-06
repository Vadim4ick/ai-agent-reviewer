// Node.js 22+. Без зависимостей. Сгенерированный код не выполняется.
// Ключ можно задать в .env рядом с этим файлом или в окружении терминала.
// DEEPSEEK_API_KEY=... node agent.js "Реализуй функцию sum(a, b)"
// ITERATIONS=5 — число циклов (3–5); DEEPSEEK_MODEL — другая модель.

const EXECUTOR_PROMPT = `Ты программист. Реализуй задачу пользователя.
Если есть предыдущий код и замечания ревьюера, исправь код с их учётом.
Верни полный актуальный код, а не diff. Не добавляй объяснений.`;

const REVIEWER_PROMPT = `Ты ревьюер кода. Проверь соответствие задаче,
корректность и граничные случаи. Дай краткие конкретные замечания.
Не переписывай код. Если проблем не нашёл, скажи об этом.
Ты только анализируешь текст: не утверждай, что запускал код или тесты.
Отвечай на русском.`;

// Единственная функция для обращения к LLM; обе роли используют её.
async function callLLM(systemPrompt, userPrompt) {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      thinking: { type: 'disabled' },
      stream: false,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek HTTP ${response.status}. Проверьте ключ, баланс и доступность API.`);
  }

  const data = await response.json();
  const choice = data.choices?.[0];
  if (choice?.finish_reason !== 'stop') {
    throw new Error(`DeepSeek не завершил ответ: ${choice?.finish_reason || 'неизвестная причина'}.`);
  }
  const content = choice.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('DeepSeek вернул пустой ответ.');
  }
  return content;
}

async function main() {
  try {
    require('node:process').loadEnvFile(require('node:path').join(__dirname, '.env'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const task = process.argv.slice(2).join(' ').trim();
  const iterations = Number(process.env.ITERATIONS ?? 3);

  if (!task) {
    throw new Error('Укажите задачу: node agent.js "Реализуй функцию sum(a, b)"');
  }
  if (!process.env.DEEPSEEK_API_KEY?.trim()) {
    throw new Error('Задайте API-ключ в переменной окружения DEEPSEEK_API_KEY.');
  }
  if (!Number.isInteger(iterations) || iterations < 3 || iterations > 5) {
    throw new Error('ITERATIONS должно быть целым числом от 3 до 5.');
  }

  let code = '';
  let review = '';
  console.log(`Задача: ${task}\nЦиклов: ${iterations}`);

  // Каждый цикл: написать/исправить код → получить ревью.
  // Даже положительное ревью не прерывает демонстрацию раньше срока.
  for (let i = 1; i <= iterations; i++) {
    console.log(`\n=== Цикл ${i}/${iterations}: исполнитель ===`);
    code = await callLLM(
      EXECUTOR_PROMPT,
      `Задача:\n${task}\n\nПредыдущий код:\n${code || 'Пока нет.'}\n\nЗамечания ревьюера:\n${review || 'Это первая итерация.'}`,
    );
    console.log(code);

    console.log(`\n=== Цикл ${i}/${iterations}: ревьюер ===`);
    review = await callLLM(REVIEWER_PROMPT, `Задача:\n${task}\n\nКод:\n${code}`);
    console.log(review);
  }

  console.log(`\n=== Итоговый код ===\n${code}`);
  console.log(`\n=== Последнее ревью ===\n${review}`);
  console.log('\nЛимит циклов достигнут. Код и замечания выше; код и тесты не запускались.');
}

main().catch(error => {
  console.error(`Ошибка: ${error.message}`);
  process.exitCode = 1;
});
