import { MotorLocal } from '../../electron/services/motor';

// Usa o mesmo agente e a mesma ponte do aplicativo, sem iniciar o servidor GGUF nos testes de interface.
MotorLocal.prototype.carregar = async function (modelo) {
    Object.assign(this.estado, { fase: 'pronto', modeloId: modelo.id, contextoDisponivel: 65536, suportaImagens: true });
};
MotorLocal.prototype.precisaRecarregar = () => false;
MotorLocal.prototype.completar = (corpo, signal) =>
    fetch('http://127.0.0.1:1/teste', { method: 'POST', body: JSON.stringify(corpo), signal });
