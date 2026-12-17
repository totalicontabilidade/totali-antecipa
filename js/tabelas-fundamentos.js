/* =====================================================================
   Totali Antecipa — códigos do DAE e fundamentos legais (texto oficial)
   Fontes conferidas em 09/09/2026: PDF "Regulamento do ICMS vigente-2002"
   e "Anexos do Regulamento do ICMS" (portal legislacaoonline.sefaz.se.gov.br),
   Portarias SEFAZ/SE 390/2016, 600/2023, 103/2006 e 251/2015, IN 17/2023,
   Decretos 289/2023, 295/2023, 717/2024, 756/2024 e 1.006/2025.
   ===================================================================== */

// Códigos de receita do DAE — Portaria SEFAZ/SE 390/2016 (classificação das receitas).
// Os códigos do cabeçalho do Mapa de Apuração (2674, 2631, 2607, 2445…) são os da planilha antiga (Portaria 103/2006).
const CODIGOS_DAE = {
  '0108': 'Antecipação Tributária Com Encerramento de Fase',
  '0146': 'Antecipação Tributária Sem Encerramento de Fase',
  '0153': 'Parcela do ICMS — Simples Nacional (complementação de alíquota interestadual)',
  '0110': 'Diferencial de Alíquota — Ativo Fixo',
  '0111': 'Diferencial de Alíquota — Uso/Consumo',
  '0102': 'Substituição Tributária Interna',
  '0114': 'Substituição Tributária Externa',
  '0140': 'Importação',
  '0145': 'Fundo de Combate à Pobreza — Antecipação',
  '0119': 'Fundo de Combate à Pobreza — Complementação de Alíquota Interestadual (Simples)',
  '0143': 'Fundo de Combate à Pobreza — Substituição Tributária Interna',
  '0150': 'Fundo de Combate à Pobreza — DIFAL',
  '0142': 'Fundo de Combate à Pobreza — ICMS Normal',
};
// De-para: receita do mapa → código atual do DAE (ICMS) e do FECOEP
const DAE_POR_RECEITA = {
  simples: { icms: '0153', fecoep: '0119' }, antecip_interest: { icms: '0146', fecoep: null }, antecip_encer: { icms: '0108', fecoep: '0145' },
  st_interna: { icms: '0102', fecoep: '0143' }, difal: { icms: '0111', fecoep: '0150' }, importacoes: { icms: '0140', fecoep: '0145' },
  cesta_opt36: { icms: '0108', fecoep: null }, cesta_opt21: { icms: '0108', fecoep: null }, cesta_nao_opt: { icms: '0108', fecoep: null },
  antecip_interna: { icms: '0146', fecoep: null }, simfaz: { icms: '0146', fecoep: null },
};

// Fundamentos legais com transcrição do texto oficial
const FUNDAMENTOS = [
  { id: 'ART785', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 785, I e § 3º', trecho: 'Ficam sujeitas ao pagamento antecipado do ICMS sem encerramento da fase de tributação as entradas interestaduais de mercadorias destinadas a comerciantes atacadistas e/ou varejistas, hipótese em que o valor do imposto a ser recolhido antecipadamente será apurado na forma do art. 788. A antecipação não encerra a fase de tributação, devendo a Nota Fiscal ser escriturada normalmente e o imposto antecipadamente recolhido, deduzido do ICMS apurado no período (art. 796). Não se aplica às operações com diferimento, suspensão, isenção ou não incidência, às devoluções e às entradas destinadas ao preparo de refeições (complementação de alíquota, art. 674-A).' },
  { id: 'ART786', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 786, I e II', trecho: 'Base de cálculo: (I) dos produtos da cesta básica, o valor da operação incluídos frete, seguro, IPI e outros encargos, ou o preço de pauta se maior; para o não optante do Regime Simplificado, acrescido ainda de MVA de 30%. (II) Das demais mercadorias, o valor que serviu de base ao ICMS na origem ou, na falta, o valor da operação, acrescido de 10% (contribuinte apto) ou de 30% (contribuinte suspenso), ou do percentual fixado pelo Secretário para o Regime Especial de Fiscalização. Incisos VI a VIII: carnes, cerâmicos e aves pelas MVAs do Anexo X.' },
  { id: 'ART787', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 787', trecho: 'Cesta básica — adquirente inscrito no CACESE ou feirante, optante do Regime Simplificado: 3,6% para sabão em barra, leite em pó e charque; 2,1% para os demais produtos, sobre a base do art. 786, I, a, vedado qualquer crédito. Não optante: alíquota interna sobre a base com MVA de 30%, deduzido o ICMS destacado na nota de aquisição.' },
  { id: 'ART788', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Arts. 788 e 789', trecho: 'O valor da antecipação será apurado pela aplicação da alíquota prevista para as operações internas sobre a base de cálculo, deduzindo-se o valor do ICMS destacado na Nota Fiscal de aquisição, observado o limite de crédito. Mercadorias com redução de base de cálculo: a antecipação corresponde à diferença entre a carga tributária de Sergipe e a do Estado de origem.' },
  { id: 'ART790', norma: 'RICMS/SE — Decreto 21.400/2002 (Dec. 1.006/2025)', dispositivo: 'Arts. 790 e 791', trecho: 'O imposto antecipado será apurado mensalmente por meio do Demonstrativo do ICMS Antecipado — DIA, recolhido na forma e no prazo estabelecidos em ato do Secretário. A omissão de documento fiscal não lançado no DIA deve ser comunicada pelo sistema Ágil; o lançamento fica para pagamento no mês subsequente ao da solicitação.' },
  { id: 'ART784', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 784', trecho: 'Antecipação COM encerramento nas entradas interestaduais destinadas a atacadistas/varejistas: (I) cesta básica (art. 40, § 3º), apurada pelo art. 787; (II) mercadorias sujeitas à substituição tributária de convênio/protocolo quando o substituto não reteve, não está inscrito, está suspenso/inapto ou o remetente está em UF não signatária — apurada na forma do art. 688, independentemente de o adquirente ser do Simples Nacional; (III) frangos vivos, mesmo que destinados a produtor, cuja base é o valor de PAUTA acrescido de 20% de MVA (art. 786, III); (VI a VIII) carnes bovina/bufalina/caprina/ovina/suína (exceto charque, itens 5 a 9 do Anexo X), cerâmicos (item 11) e carnes e demais produtos comestíveis frescos, resfriados, congelados, salgados ou temperados resultantes do abate de AVES (item 10). § 3º: a antecipação deste artigo, com a MVA de 40% dos itens 03 e 04 do Anexo X, alcança também as entradas interestaduais de açougueiro, ambulante, barraqueiro, bodegueiro, cantina, clube social, feirante e blocos carnavalescos, e as aquisições internas de produtor rural feitas por eles. § 4º: quem usa as carnes de ave do inciso VIII como INSUMO pode creditar-se do imposto pago por antecipação e do destacado na nota, desde que as saídas sejam tributadas.' },
  { id: 'ART674A', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 674-A (Simples Nacional)', trecho: 'O optante do Simples Nacional deve recolher a complementação da alíquota interestadual: base = valor que serviu de base ao ICMS na entrada interestadual, acrescido de IPI, frete, carreto e demais despesas; aplica-se a alíquota interna e deduz-se o valor da alíquota legalmente prevista para a operação interestadual, ainda que outra seja indicada no documento. Aplica-se a todas as entradas interestaduais, inclusive uso/consumo e ativo; não gera crédito; apurada no DIA. § 8º: o adquirente paga também 1% ou 2% de FECOEP sobre a mesma base, em código próprio, na mesma data.' },
  { id: 'ART616CA', norma: 'RICMS/SE — Decreto 21.400/2002 (Dec. 289/2023)', dispositivo: 'Arts. 616-C-A e 616-C-B (FECOEP)', trecho: 'O adicional do FECOEP não se aplica ao fornecimento de alimentação, transporte de passageiros, energia residencial até 150 kWh, produtos da cesta básica, medicamentos de uso humano, material escolar e às operações sujeitas à antecipação tributária SEM encerramento (art. 785). Também não incide na aquisição de bens para o ativo imobilizado, nas operações com alíquota ad rem e nos insumos de indústrias e restaurantes do Simples.' },
  { id: 'ART616F', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 616-F, §§ 2º-A e 2º-B; art. 616-G', trecho: 'Planilha mensal do FECOEP: regime normal — nas operações sujeitas a antecipação com encerramento de fase; Simples Nacional — complementação interestadual de alíquota, antecipação com encerramento, ST interna e importação. Recolhimento em código de receita próprio (DAE), na mesma data de vencimento da receita principal.' },
  { id: 'ART40', norma: 'RICMS/SE — Decreto 21.400/2002', dispositivo: 'Art. 40, VIII, b e § 3º (cesta básica, 12%)', trecho: 'Produtos da cesta básica: arroz; feijão; leite in natura e pasteurizado; leite em pó (exceto modificado); café torrado e moído (exceto solúvel, gourmet e em cápsula); sal refinado; óleo de soja; sabão em barra; manteiga comum; queijo coalho; requeijão tipo queijo-manteiga (exceto cremoso ou em bisnaga); charque; farinha e fubá de milho pré-cozido e flocos de milho; pescado (exceto enlatado, seco/salgado, crustáceos, moluscos e as espécies listadas). CARNE NÃO está na lista: o item 2 da alínea "b" ("carne e demais produtos comestíveis resultantes do abate de gado bovino, bufalino, ovino e suínos") foi REVOGADO pelo Decreto 25.631/08, com efeitos a partir de 01/11/2008 — só o charque (inciso XII) permaneceu.' },
  { id: 'ART40XIV', norma: 'RICMS/SE — Decreto 21.400/2002 (Lei 9.176/2023; Dec. 295/2023)', dispositivo: 'Art. 40, I e XIV (alíquotas de carne e ave)', trecho: 'XIV — 19% (dezenove por cento) aves abatidas e produtos de sua matança, em estado natural, congelados, ou simplesmente temperados, a partir de 01/01/2024. As demais carnes seguem a alíquota modal do inciso I, também de 19%, por não haver previsão específica nem redução de base vigente (os itens 17 e 26 do Anexo II — 16,67% e 29,17% — foram revogados; o item 25, de 58,33%, só alcança a SAÍDA interestadual). FECOEP: carne e ave não constam do art. 40-C (2 pontos) nem das exclusões do art. 616-C-A, logo recebem 1 ponto pelo art. 40-D.' },
  { id: 'ART598E', norma: 'RICMS/SE — Decreto 21.400/2002 (Dec. 30.204/2016)', dispositivo: 'Art. 598-E (aves abatidas em Sergipe)', trecho: 'Fica dispensado o lançamento e o pagamento do imposto referente às saídas INTERNAS de aves vivas destinadas a abate em qualquer estabelecimento abatedor do Estado de Sergipe, bem como nas operações internas subsequentes ao referido abate, com os produtos comestíveis frescos, resfriados, congelados ou temperados, resultantes do abate de aves. Na emissão das notas fiscais há destaque do ICMS exclusivamente para efeito de crédito do adquirente. A dispensa é das operações INTERNAS — a entrada interestadual continua sujeita à antecipação do art. 784, VIII.' },
  { id: 'ANEXOX', norma: 'RICMS/SE — Anexo X (Decretos 717/2024 e 756/2024)', dispositivo: 'Itens 1 a 11', trecho: 'MVA nas aquisições interestaduais (origem 4% / 7% / 12%) e interna: carnes bovina, ovina, bufalina, caprina e suína (itens 5 a 9) 30,37% / 26,30% / 19,51% e 10%; aves (item 10) 43,57% / 39,09% / 31,61% e 21,14%; cerâmicos e agregados (item 11) 68,30% / 63,04% / 54,27% e 42%; cesta básica não optante (item 2) 30%; blocos carnavalescos (3) e açougueiro/ambulante/feirante/microempresa (4) 40%. Item 12 (perfumaria) revogado desde 01/01/2019.' },
  { id: 'IN17', norma: 'Instrução Normativa SEFAZ/SE 17/2023', dispositivo: 'Arts. 2º, 4º e 4º-bis', trecho: 'Contribuinte inapto recolhe o ICMS antecipado na primeira repartição fazendária por onde transitar a mercadoria; no posto fiscal a antecipação sem encerramento é cobrada com 30% de agregação e, sem destinatário certo, com 40%. Cobrança exigida quando o imposto for igual ou superior a 1 UFP/SE.' },
  { id: 'PORT600', norma: 'Portaria SEFAZ/SE 600/2023 (prazos)', dispositivo: 'Anexo Único', trecho: 'Antecipação tributária COM e SEM encerramento de fase e complementação de alíquota (Simples): até o dia 25 do mês subsequente (agenda tributária SEFAZ/SE; o DIA fica disponível a partir do dia 2). ICMS normal e ST externa geral: dia 9; ST interna: dia 5; DIFAL: dia 9 (interestadual dia 15). O FECOEP segue a data da receita principal (art. 616-G, § 3º). Prorrogações são publicadas por portaria (ex.: Portaria 291/2026 estendeu agosto/2026 até 28/08).' },
  { id: 'PORT390', norma: 'Portaria SEFAZ/SE 390/2016 (códigos do DAE)', dispositivo: 'Anexo Único', trecho: '0108 antecipação com encerramento; 0146 antecipação sem encerramento; 0153 parcela do ICMS — Simples Nacional; 0110/0111 diferencial de alíquota ativo/uso-consumo; 0102 ST interna; 0140 importação; FECOEP: 0145 antecipação, 0119 complementação de alíquota, 0143 ST interna, 0150 DIFAL, 0142 ICMS normal.' },
  { id: 'PORT103', norma: 'Portaria SEFAZ/SE 103/2006 (Mapa de Apuração do ICMS)', dispositivo: 'Anexos I e II', trecho: 'Institui o Mapa de Apuração do ICMS e o manual de preenchimento (colunas A a T; 14 tipos de receita). A Portaria 253/2016 vedou o uso da planilha para fatos geradores posteriores a 01/06/2016; hoje a apuração oficial é o DIA e o mapa segue como memória de cálculo.' },
  { id: 'PORT251', norma: 'Portaria SEFAZ/SE 251/2015 (DIA)', dispositivo: 'Arts. 1º a 6º', trecho: 'O DIA é disponibilizado a partir do dia 2 do mês seguinte ao registro da nota; o contribuinte pode alterar valores até a data de vencimento do ICMS antecipado e emitir o DAE; nota registrada cuja mercadoria ainda não entrou pode ser adiada para o período seguinte.' },
  { id: 'RES22', norma: 'Resolução do Senado Federal nº 22/1989', dispositivo: 'Art. 1º', trecho: 'A alíquota do ICMS nas operações interestaduais será de 12%; nas operações de contribuintes das Regiões Sul e Sudeste destinadas às Regiões Norte, Nordeste, Centro-Oeste e ao Espírito Santo, 7%.' },
  { id: 'RES13', norma: 'Resolução do Senado Federal nº 13/2012', dispositivo: 'Art. 1º', trecho: 'A alíquota do ICMS nas operações interestaduais com bens importados do exterior será de 4%.' },
  { id: 'MVA_AJ', norma: 'Convênio ICMS 142/2018', dispositivo: 'Cláusula décima primeira', trecho: 'MVA ajustada = [(1 + MVA original) × (1 − alíquota interestadual) ÷ (1 − alíquota interna)] − 1.' },
  { id: 'LC123_23', norma: 'Lei Complementar 123/2006', dispositivo: 'Art. 23, § 1º', trecho: 'As pessoas jurídicas não optantes do Simples terão direito a crédito correspondente ao ICMS incidente sobre as aquisições de mercadorias de optante do Simples Nacional.' },
];

// ANEXO II, ITEM 4 do RICMS/SE — máquinas, aparelhos e equipamentos industriais (Convs. ICMS 52/91, 87/91, 90/91 e outros; Decreto 19.340/00).
// Texto lido em docs/ricms-se/Anexos_RICMS_SE_texto.txt (item 4, inciso I, "b": base de 73,3334% nas operações interestaduais desde 01/08/2000).
// 489 NCM de 8 dígitos extraídos da tabela do item (Conv. ICMS 89/09 e 112/08). Nota 2 do item: vale de 17/10/1991 a 31/12/2026
// (Decreto 1.401/2026, Conv. ICMS 10/2026) — depois disso depende de nova prorrogação, por isso o motor confere a data da nota.
const ANEXO2_ITEM4 = (() => {
  const lista = [
  '48115122', '73071920', '82071900', '82073000', '82075011', '84021100', '84021200', '84021900', '84022000', '84041010',
  '84042000', '84051000', '84061000', '84068100', '84068200', '84101100', '84101200', '84101300', '84109000', '84128000',
  '84137010', '84137080', '84137090', '84143011', '84143021', '84148012', '84148013', '84148019', '84148031', '84148032',
  '84148033', '84148038', '84148039', '84161000', '84162010', '84162090', '84163000', '84169000', '84171010', '84171020',
  '84171090', '84172000', '84178010', '84178020', '84178090', '84186910', '84186920', '84186999', '84193200', '84193900',
  '84194010', '84194020', '84194090', '84195010', '84195021', '84195022', '84195029', '84195090', '84196000', '84198110',
  '84198190', '84198911', '84198919', '84198920', '84198930', '84198940', '84198999', '84201010', '84201090', '84209100',
  '84211110', '84211190', '84211290', '84211910', '84211990', '84212990', '84213990', '84222000', '84223010', '84223021',
  '84223022', '84223023', '84223029', '84224010', '84224020', '84224030', '84224090', '84232000', '84233011', '84233019',
  '84233090', '84238110', '84238190', '84238200', '84238900', '84242000', '84243010', '84243020', '84243030', '84243090',
  '84248990', '84251100', '84251910', '84251990', '84253110', '84253190', '84253910', '84253990', '84261100', '84262000',
  '84263000', '84269900', '84279000', '84281000', '84282010', '84282090', '84283100', '84283200', '84283300', '84283910',
  '84283920', '84283930', '84283990', '84342010', '84342090', '84351000', '84371000', '84378010', '84378090', '84381000',
  '84382011', '84382019', '84382090', '84383000', '84383090', '84384000', '84385000', '84386000', '84388020', '84388090',
  '84391010', '84391020', '84391030', '84391090', '84392000', '84393010', '84393020', '84393030', '84393090', '84401011',
  '84401019', '84401020', '84401090', '84411010', '84411090', '84412000', '84413010', '84413090', '84414000', '84418000',
  '84423010', '84423020', '84431110', '84431190', '84431200', '84431310', '84431321', '84431329', '84431390', '84431400',
  '84431500', '84431600', '84431710', '84431790', '84431990', '84433910', '84439191', '84439192', '84439199', '84440010',
  '84440020', '84440090', '84451110', '84451120', '84451190', '84451200', '84451300', '84451910', '84451921', '84451922',
  '84451923', '84451924', '84451925', '84451926', '84451927', '84451929', '84452000', '84453010', '84453090', '84454011',
  '84454012', '84454018', '84454019', '84454021', '84454029', '84454031', '84454039', '84454040', '84454090', '84459010',
  '84459020', '84459030', '84459040', '84459090', '84461010', '84461090', '84462100', '84462900', '84463010', '84463020',
  '84463030', '84463040', '84463090', '84471100', '84471200', '84472021', '84472029', '84472030', '84479010', '84479020',
  '84479090', '84481110', '84481120', '84481190', '84481900', '84490010', '84490020', '84490080', '84501100', '84501200',
  '84501900', '84502010', '84502090', '84511000', '84512100', '84512910', '84512990', '84513010', '84513091', '84513099',
  '84514010', '84514021', '84514029', '84514090', '84515010', '84515020', '84515090', '84518000', '84522110', '84522120',
  '84522190', '84522910', '84522921', '84522922', '84522923', '84522924', '84522925', '84522929', '84531010', '84531090',
  '84532000', '84538000', '84541000', '84542010', '84542090', '84543010', '84543020', '84543090', '84549000', '84549010',
  '84549090', '84551000', '84552110', '84552190', '84552210', '84552290', '84553010', '84553020', '84553090', '84559000',
  '84563011', '84563019', '84563090', '84571000', '84572010', '84572090', '84573010', '84573090', '84581110', '84581191',
  '84581199', '84581910', '84581990', '84589100', '84589900', '84591000', '84592110', '84592191', '84592199', '84592900',
  '84593100', '84593900', '84594000', '84595100', '84595900', '84596100', '84596900', '84597000', '84601100', '84601900',
  '84602100', '84602900', '84603100', '84603900', '84604011', '84604019', '84604091', '84604099', '84609011', '84609012',
  '84609019', '84609090', '84612010', '84612090', '84613010', '84613090', '84614010', '84614091', '84614099', '84615010',
  '84615020', '84615090', '84619010', '84619090', '84621011', '84621019', '84621090', '84622100', '84622900', '84623100',
  '84623910', '84623990', '84624100', '84624900', '84629111', '84629119', '84629191', '84629199', '84629910', '84629920',
  '84629990', '84631010', '84631020', '84631090', '84632010', '84632091', '84632099', '84633000', '84639010', '84639090',
  '84641000', '84642010', '84642021', '84642029', '84642090', '84649011', '84649019', '84649090', '84651000', '84659110',
  '84659120', '84659190', '84659211', '84659219', '84659290', '84659310', '84659390', '84659400', '84659511', '84659512',
  '84659591', '84659592', '84659600', '84659900', '84662010', '84663000', '84669100', '84669200', '84669319', '84669320',
  '84669330', '84669340', '84669350', '84669360', '84669410', '84669420', '84669430', '84669490', '84671110', '84671190',
  '84671900', '84678100', '84678900', '84681000', '84682000', '84688010', '84688090', '84741000', '84742010', '84742090',
  '84743100', '84743200', '84743900', '84748010', '84748090', '84751000', '84752100', '84752910', '84752990', '84771011',
  '84771019', '84771021', '84771029', '84771091', '84771099', '84772010', '84772090', '84773010', '84773090', '84774010',
  '84774090', '84775100', '84775911', '84775919', '84775990', '84778010', '84778090', '84781090', '84792000', '84793000',
  '84794000', '84798110', '84798190', '84798922', '84798999', '84801000', '84803000', '84804100', '84804910', '84804990',
  '84805000', '84806000', '84807100', '84807900', '84818093', '84818095', '84818097', '84818099', '84834010', '84834090',
  '85044010', '85044090', '85141010', '85142011', '85142020', '85143011', '85143021', '85143090', '85149000', '85152100',
  '85153110', '85153190', '85153900', '85158010', '85158090', '85433000', '85437099', '86071919', '90241090',
  ];
  const set = new Set(lista);
  return { baseInterestadual: 73.3334, ate: '2026-12-31', total: lista.length, contem: ncm => set.has(String(ncm || '').replace(/\D/g, '').slice(0, 8)) };
})();
