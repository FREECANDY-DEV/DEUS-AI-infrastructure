document.addEventListener('DOMContentLoaded', () => {
    const liquidContainer = document.querySelector('.liquid-ai-container');
    const liquidOrb = document.getElementById('liquidOrb');
    const blobText = document.querySelector('.blob-text');

    liquidContainer.addEventListener('click', (e) => {
        // Create a ripple effect on the body
        const ripple = document.createElement('div');
        ripple.classList.add('ripple');
        ripple.style.left = e.clientX + 'px';
        ripple.style.top = e.clientY + 'px';
        document.body.appendChild(ripple);

        // Add the splash class to the container
        liquidContainer.classList.add('pressed');
        blobText.style.opacity = '0';

        setTimeout(() => {
            // Restore orb after the splash
            liquidContainer.classList.remove('pressed');
            blobText.style.opacity = '1';
            blobText.innerText = "INITIALIZED";
            
            // Remove ripple
            ripple.remove();
        }, 1000);

        setTimeout(() => {
            blobText.innerText = "PRESS ME";
        }, 4000);
    });

    // Subtly follow mouse
    document.addEventListener('mousemove', (e) => {
        const x = (e.clientX / window.innerWidth - 0.5) * 20;
        const y = (e.clientY / window.innerHeight - 0.5) * 20;
        liquidContainer.style.transform = `rotateX(${-y}deg) rotateY(${x}deg)`;
    });
});
