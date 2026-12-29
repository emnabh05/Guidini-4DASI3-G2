export interface RecuImprimable {
  reference: string;
  experience: string;
  voyageur: string;
  dateExperience: string;
  nombreVoyageurs: number;
  montant: number;
  montantDon?: number;
  voyageurSolidaire?: boolean;
  modePaiement: string;
  statutPaiement: string;
  carte?: string;
}

/** Ouvre un reçu compact et imprimable, distinct du billet QR. */
export function ouvrirRecuImprimable(recu: RecuImprimable): boolean {
  const fenetre = window.open('', '_blank', 'width=560,height=720');
  if (!fenetre) return false;
  const echapper = (valeur: string) => valeur.replace(/[&<>"']/g, (caractere) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[caractere]!);
  const paye = recu.statutPaiement === 'VALIDE';
  const type = paye ? 'REÇU DE PAIEMENT' : 'JUSTIFICATIF DE RÉSERVATION';
  const monnaie = (montant: number) => `${montant.toLocaleString('fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} DT`;
  const don = recu.montantDon ?? 0;
  const emis = new Date().toLocaleString('fr-TN', { dateStyle: 'long', timeStyle: 'short' });
  fenetre.document.open();
  fenetre.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${type} ${echapper(recu.reference)}</title><style>
    *{box-sizing:border-box}body{margin:0;padding:24px;background:#f3f6fb;color:#17315d;font:14px Arial,sans-serif}.receipt{max-width:450px;margin:0 auto;background:#fff;border:1px solid #dce5f0;border-radius:14px;overflow:hidden;box-shadow:0 12px 30px #10295712}.stripe{height:6px;background:linear-gradient(90deg,#f4771b 0 30%,#102957 30%)}header{padding:22px 25px 17px;border-bottom:1px solid #e8edf4;display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.brand{font-size:22px;font-weight:800}.brand i{color:#f4771b;font-style:normal}header small{display:block;margin-top:4px;color:#71819a;font-size:10px}.kind{text-align:right;color:#e66b13;font-size:10px;font-weight:bold;letter-spacing:1.3px}.ref{margin-top:8px;color:#102957;font-size:14px;font-weight:bold}.content{padding:22px 25px}.state,.solidarity{display:inline-block;padding:6px 10px;border-radius:18px;background:#e9f7ee;color:#207b49;font-size:11px;font-weight:bold}.solidarity{margin-left:6px;background:#e9f8ef;color:#187248}.experience{margin:15px 0 17px;font-size:18px;font-weight:bold}.rows{border-top:1px solid #e8edf4}.row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #edf1f6}.row span{color:#71819a}.row b{text-align:right;overflow-wrap:anywhere}.don-row b{color:#188158}.total{display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding:14px;border-radius:10px;background:#fff5ec}.total span{font-weight:bold}.total b{color:#e96e16;font-size:21px}.foot{padding:14px 25px;background:#f7f9fc;color:#73839a;font-size:10px;line-height:1.5}.actions{text-align:center;margin:14px}.actions button{border:0;border-radius:8px;background:#f4771b;color:#fff;padding:10px 17px;font-weight:bold;cursor:pointer}@media print{body{padding:0;background:#fff}.receipt{max-width:none;border:0;border-radius:0;box-shadow:none}.actions{display:none}}
    </style></head><body><article class="receipt"><div class="stripe"></div><header><div><div class="brand"><i>✦</i> Guidini</div><small>Explore · Réservez · Vivez la Tunisie</small></div><div><div class="kind">${type}</div><div class="ref">${echapper(recu.reference)}</div></div></header><section class="content"><span class="state">${paye ? 'Paiement validé' : 'Paiement à régler'}</span>${recu.voyageurSolidaire ? '<span class="solidarity">Voyageur solidaire 💚</span>' : ''}<div class="experience">${echapper(recu.experience)}</div><div class="rows"><div class="row"><span>Voyageur principal</span><b>${echapper(recu.voyageur)}</b></div><div class="row"><span>Date de l’expérience</span><b>${echapper(recu.dateExperience)}</b></div><div class="row"><span>Voyageurs</span><b>${recu.nombreVoyageurs}</b></div><div class="row"><span>Mode de paiement</span><b>${echapper(recu.modePaiement)}</b></div><div class="row"><span>Statut</span><b>${echapper(recu.statutPaiement)}</b></div>${recu.carte ? `<div class="row"><span>Carte</span><b>${echapper(recu.carte)}</b></div>` : ''}${don > 0 ? `<div class="row don-row"><span>Don solidaire 💚</span><b>${monnaie(don)}</b></div>` : ''}<div class="row"><span>Émis le</span><b>${echapper(emis)}</b></div></div><div class="total"><span>Montant total</span><b>${echapper(monnaie(recu.montant))}</b></div></section><footer class="foot">Guidini · Document de démonstration. Les paiements ne constituent pas une transaction bancaire réelle.</footer></article><div class="actions"><button onclick="window.print()">Imprimer / enregistrer en PDF</button></div></body></html>`);
  fenetre.document.close();
  return true;
}
