<script setup lang="ts">
// Aba reservada para dados de fora do Caido: ASM e CMDB. O formato de cada importação
// ainda está em estudo; por enquanto a aba só marca o lugar.
</script>

<template>
  <div>
    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">ASM (gestão da superfície de ataque)</h3>
        <span class="eht-status eht-status--neutral">Em estudo</span>
      </div>
      <p class="eht-note" style="margin: 0;">
        Aqui vão entrar os ativos que o ASM já conhece para este sistema: hosts, portas, serviços, tecnologias e
        achados abertos. A ideia é comparar com o que o Caido viu e com o escopo declarado. O formato da importação
        ainda não foi definido.
      </p>
    </div>

    <div class="eht-section">
      <div class="eht-section-head">
        <h3 class="eht-section-title">CMDB (cadastro da aplicação)</h3>
        <span class="eht-status eht-status--neutral">Em estudo</span>
      </div>
      <p class="eht-note" style="margin: 0;">
        Aqui vão entrar os dados do sistema no CMDB: nome oficial, responsáveis, criticidade de negócio, ambientes,
        componentes e integrações. A ideia é preencher o cadastro do alvo a partir deles. O formato da importação
        ainda não foi definido.
      </p>
    </div>
  </div>
</template>
